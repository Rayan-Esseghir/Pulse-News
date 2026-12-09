/**
 * js/app.js — Pulse Editorial Application Orchestrator
 */

import { TOPICS } from './feeds.js';
import { loadProfile, saveProfile, exportOpml } from './storage.js';
import { formatRelativeTime, formatDateTime, getUiLang, t } from './i18n.js';
import { extractTrendingIntelligence } from './trends.js';
import { applyFiltersAndSort, SMART_VIEWS } from './filters.js';
import { fetchFullArticle, translateTextApi } from './reader.js';
import { iconHtml } from './icons.js';
import { initCommandPalette, buildPaletteItems } from './commandPalette.js';
import {
  renderFeed,
  renderFeedSkeleton,
  renderMorningEdition,
  selectMorningEditionStories,
  renderSavedHeader,
  renderReaderPage,
  renderTrendsView,
  renderSocialHeader,
  renderSettingsView,
  esc,
} from './ui.js';

const PINNED_TOPICS = new Set(['algeria', 'world', 'tech', 'ai', 'finance', 'sports', 'science']);

const state = {
  view: 'today',
  prevViewHash: '#today',
  articles: [],
  socialPosts: [],
  sources: [],
  googleTrends: [],
  geo: 'DZ',
  profile: null,
  nextCursor: null,
  hasMore: false,
  totalArticles: 0,
  topic: 'all',
  topics: [],
  region: 'all',
  lang: 'all',
  timeWindow: 'all',
  platform: 'all',
  platforms: [],
  sort: 'trending',
  searchQuery: '',
  cleanFeed: true,
  onlyUnread: false,
  allowedNoiseIds: [],
  activeArticleId: null,
  lastRenderedItems: [],
  lastVisitAt: 0,
  lastUpdatedAt: 0,
  isRefreshing: false,
  isLoadingMore: false,
  intelCache: { key: '', value: null },
};

const els = {
  headerDate: document.getElementById('headerDate'),
  refreshStatusText: document.getElementById('refreshStatusText'),
  feedContainer: document.getElementById('feedContainer'),
  readerContainer: document.getElementById('readerContainer'),
  subViewContainer: document.getElementById('subViewContainer'),
  savedCount: document.getElementById('savedCount'),
  searchInput: document.getElementById('searchInput'),
  searchHelpBtn: document.getElementById('searchHelpBtn'),
  searchHelpPopover: document.getElementById('searchHelpPopover'),
  regionFilter: document.getElementById('regionFilter'),
  langFilter: document.getElementById('langFilter'),
  timeFilter: document.getElementById('timeFilter'),
  sortSelect: document.getElementById('sortSelect'),
  layoutSelect: document.getElementById('layoutSelect'),
  themeSelect: document.getElementById('themeSelect'),
  refreshBtn: document.getElementById('refreshBtn'),
  settingsToggleBtn: document.getElementById('settingsToggleBtn'),
  settingsPopover: document.getElementById('settingsPopover'),
  sectionBar: document.getElementById('sectionBar'),
  moreTopicsBtn: document.getElementById('moreTopicsBtn'),
  moreTopicsMenu: document.getElementById('moreTopicsMenu'),
  progressTrack: document.getElementById('readingProgressTrack'),
  progressFill: document.getElementById('readingProgressFill'),
};

function normalizeTheme(theme) {
  if (theme === 'paper' || theme === 'dark' || theme === 'sepia' || theme === 'auto') return theme;
  if (theme === 'light') return 'paper';
  if (theme === 'obsidian' || theme === 'oled' || theme === 'terminal') return 'dark';
  return 'auto';
}

function normalizeLayout(layout) {
  return layout === 'list' ? 'list' : 'frontpage';
}

function updateHeaderDate() {
  if (!els.headerDate) return;
  const uiLang = getUiLang(state.lang);
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.lang = uiLang;

  const now = new Date();
  els.headerDate.dateTime = now.toISOString().slice(0, 10);
  els.headerDate.textContent = formatDateTime(now.getTime(), uiLang, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function applyUiTranslations() {
  const uiLang = getUiLang(state.lang);
  const tabMap = {
    today: 'frontPage',
    video: 'video',
    algeria: 'algeria',
    world: 'world',
    tech: 'tech',
    ai: 'ai',
    finance: 'business',
    sports: 'sports',
    science: 'science',
  };
  els.sectionBar?.querySelectorAll('.section-tab').forEach((tab) => {
    const key = tabMap[tab.dataset.section || tab.dataset.topic];
    if (key) tab.textContent = t(key, uiLang);
  });
  const savedTab = els.sectionBar?.querySelector('[data-section="saved"]');
  if (savedTab && savedTab.firstChild) {
    savedTab.firstChild.textContent = `${t('saved', uiLang)} `;
  }
  const moreSpan = els.moreTopicsBtn?.querySelector('span');
  if (moreSpan) moreSpan.textContent = t('more', uiLang);

  const cleanBtn = document.getElementById('cleanFeedBtn');
  if (cleanBtn) cleanBtn.textContent = t(state.cleanFeed ? 'cleanFeedOn' : 'cleanFeedOff', uiLang);
  const hideBtn = document.getElementById('hideReadBtn');
  if (hideBtn) hideBtn.textContent = t(state.onlyUnread ? 'hideReadOn' : 'hideReadOff', uiLang);
  const refSpan = els.refreshBtn?.querySelector('span');
  if (refSpan) refSpan.textContent = t('refresh', uiLang);
}

function applyAppearance() {
  const s = state.profile?.settings || {};
  const theme = normalizeTheme(s.theme);
  const layout = normalizeLayout(s.layout);
  s.theme = theme;
  s.layout = layout;

  if (theme === 'auto') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }

  if (els.themeSelect) els.themeSelect.value = theme;
  if (els.layoutSelect) els.layoutSelect.value = layout;
  if (els.savedCount) els.savedCount.textContent = String((state.profile?.bookmarks || []).length);
  const hideReadBtn = document.getElementById('hideReadBtn');
  if (hideReadBtn) {
    hideReadBtn.classList.toggle('btn-accent', Boolean(state.onlyUnread));
    hideReadBtn.setAttribute('aria-pressed', String(Boolean(state.onlyUnread)));
    hideReadBtn.textContent = state.onlyUnread ? 'Hide read: On' : 'Hide read: Off';
  }
}

function applySmartView(viewObj) {
  const f = viewObj.filters || viewObj;
  state.view = 'today';
  state.topic = f.topic || 'all';
  state.topics = Array.isArray(f.topics) ? [...f.topics] : [];
  state.platform = f.platform || 'all';
  state.platforms = Array.isArray(f.platforms) ? [...f.platforms] : [];
  state.timeWindow = f.timeWindow || 'all';
  state.sort = f.sort || 'trending';
  if (els.timeFilter) els.timeFilter.value = state.timeWindow;
  if (els.sortSelect) els.sortSelect.value = state.sort;
  window.location.hash = '#today';
  updateSectionBarActive();
  renderAll();
}

function saveCurrentFiltersAsView(nameInput) {
  const name = (nameInput || '').trim() || `Custom View ${(state.profile.savedViews || []).length + 1}`;
  const topics = state.topics.length ? [...state.topics] : (state.topic !== 'all' ? [state.topic] : []);
  const platforms = state.platforms.length ? [...state.platforms] : (state.platform !== 'all' ? [state.platform] : []);
  const newView = {
    id: `view-${Date.now()}`,
    name,
    topics,
    platforms,
    timeWindow: state.timeWindow,
    sort: state.sort,
  };
  state.profile.savedViews = [newView, ...(state.profile.savedViews || [])];
  saveProfile(state.profile);
  renderMoreMenu();
  showStatusBanner(`Saved view "${name}"`);
}

function renderMoreMenu() {
  if (!els.moreTopicsMenu) return;
  const extraTopics = TOPICS.filter((t) => !PINNED_TOPICS.has(t.id));
  els.moreTopicsMenu.textContent = '';

  const customViews = state.profile?.savedViews || [];
  const allViews = [...customViews, ...SMART_VIEWS];
  if (allViews.length > 0) {
    allViews.forEach((v) => {
      const row = document.createElement('div');
      row.className = 'flex-between';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'more-topic-item';
      btn.textContent = v.name;
      btn.addEventListener('click', () => {
        els.moreTopicsMenu.classList.add('hidden');
        els.moreTopicsBtn.setAttribute('aria-expanded', 'false');
        applySmartView(v);
      });
      row.appendChild(btn);
      if (v.id && v.id.startsWith('view-')) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn-sm';
        del.setAttribute('aria-label', `Delete view ${v.name}`);
        del.innerHTML = iconHtml('close');
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          state.profile.savedViews = (state.profile.savedViews || []).filter((x) => x.id !== v.id);
          saveProfile(state.profile);
          renderMoreMenu();
        });
        row.appendChild(del);
      }
      els.moreTopicsMenu.appendChild(row);
    });
    const hrViews = document.createElement('hr');
    hrViews.className = 'popover-divider';
    els.moreTopicsMenu.appendChild(hrViews);
  }

  extraTopics.forEach((t) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `more-topic-item${state.topic === t.id ? ' active' : ''}`;
    btn.textContent = t.label;
    btn.addEventListener('click', () => {
      state.view = 'today';
      state.topic = t.id;
      window.location.hash = '#today';
      els.moreTopicsMenu.classList.add('hidden');
      els.moreTopicsBtn.setAttribute('aria-expanded', 'false');
      updateSectionBarActive();
      renderAll();
    });
    els.moreTopicsMenu.appendChild(btn);
  });

  const hr = document.createElement('hr');
  hr.className = 'popover-divider';
  els.moreTopicsMenu.appendChild(hr);

  [
    { label: 'Trends', hash: '#trends' },
    { label: 'Social', hash: '#social' },
    { label: 'Sources & Rules', hash: '#settings' },
  ].forEach((nav) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'more-topic-item';
    btn.textContent = nav.label;
    btn.addEventListener('click', () => {
      els.moreTopicsMenu.classList.add('hidden');
      els.moreTopicsBtn.setAttribute('aria-expanded', 'false');
      window.location.hash = nav.hash;
    });
    els.moreTopicsMenu.appendChild(btn);
  });
}

function updateSectionBarActive() {
  if (!els.sectionBar) return;
  els.sectionBar.querySelectorAll('.section-tab').forEach((tab) => {
    const sec = tab.dataset.section;
    const top = tab.dataset.topic;
    let isActive = false;
    if (sec === 'today' && state.view === 'today' && state.topic === 'all') isActive = true;
    else if (sec === 'video' && state.view === 'video') isActive = true;
    else if (sec === 'saved' && state.view === 'saved') isActive = true;
    else if (top && state.view === 'today' && state.topic === top) isActive = true;
    tab.classList.toggle('active', isActive);
  });
}

function parseHash() {
  const hash = window.location.hash || '#today';
  if (hash.startsWith('#/read/')) {
    const id = decodeURIComponent(hash.slice('#/read/'.length));
    state.view = 'read';
    state.activeArticleId = id;
    return;
  }
  const clean = hash.replace('#', '');
  if (['today', 'video', 'trends', 'social', 'saved', 'settings'].includes(clean)) {
    state.view = clean;
    state.prevViewHash = `#${clean}`;
    state.activeArticleId = null;
  } else {
    state.view = 'today';
    state.prevViewHash = '#today';
    state.activeArticleId = null;
  }
}

function markArticleVisited(articleId) {
  if (!state.profile || !articleId) return;
  const hist = state.profile.readHistory || [];
  if (!hist.includes(articleId)) {
    state.profile.readHistory = [articleId, ...hist].slice(0, 500);
    saveProfile(state.profile);
  }
}

function findArticleById(id) {
  return (
    state.articles.find((a) => a.id === id) ||
    state.socialPosts.find((a) => a.id === id) ||
    (state.profile?.bookmarks || []).find((a) => a.id === id) ||
    null
  );
}

function openArticleRoute(art) {
  if (!art) return;
  if (state.view !== 'read') {
    state.prevViewHash = window.location.hash || '#today';
  }
  markArticleVisited(art.id);
  window.location.hash = `#/read/${encodeURIComponent(art.id)}`;
}

function updateReadingProgress() {
  if (state.view !== 'read') {
    els.progressTrack.classList.add('hidden');
    return;
  }
  els.progressTrack.classList.remove('hidden');
  const doc = document.documentElement;
  const scrollTop = doc.scrollTop || document.body.scrollTop;
  const scrollHeight = doc.scrollHeight - doc.clientHeight;
  const pct = scrollHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / scrollHeight) * 100)) : 0;
  els.progressFill.style.width = `${pct}%`;
}

document.addEventListener('DOMContentLoaded', async () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  state.profile = await loadProfile();
  state.onlyUnread = Boolean(state.profile.settings?.hideRead);
  state.lastVisitAt = state.profile.lastVisitAt || Number(localStorage.getItem('pulse_last_visit_at') || 0);
  const nowTs = Date.now();
  localStorage.setItem('pulse_last_visit_at', String(nowTs));
  state.profile.lastVisitAt = nowTs;
  saveProfile(state.profile);

  applyAppearance();
  updateHeaderDate();
  applyUiTranslations();
  renderMoreMenu();
  parseHash();
  updateSectionBarActive();
  bindEvents();

  if (state.view !== 'read') {
    renderFeedSkeleton(els.feedContainer, normalizeLayout(state.profile.settings?.layout));
  }

  const results = await Promise.allSettled([
    loadSources(),
    loadArticles(),
    loadSocial(),
    loadGoogleTrends(state.geo),
  ]);

  if (results.some((r) => r.status === 'rejected')) {
    showStatusBanner('Some feeds could not be loaded. Showing cached data.', true);
  }
  if (state.articles.length === 0) {
    triggerRefreshWithProgress();
  } else {
    state.lastUpdatedAt = Date.now();
    updateRefreshStatusText();
  }
  startAutoRefreshTimers();
  renderAll();
});

function updateRefreshStatusText(customText = '') {
  if (!els.refreshStatusText) return;
  if (customText) {
    els.refreshStatusText.textContent = customText;
    return;
  }
  if (!state.lastUpdatedAt) {
    els.refreshStatusText.textContent = '';
    return;
  }
  const locale = state.lang === 'all' ? 'en' : state.lang;
  const diffMin = Math.floor((Date.now() - state.lastUpdatedAt) / 60000);
  if (diffMin < 1) {
    els.refreshStatusText.textContent = 'Updated just now';
  } else {
    els.refreshStatusText.textContent = `Updated ${formatRelativeTime(state.lastUpdatedAt, locale)}`;
  }
}

let autoRefreshTimer = null;
let statusTickTimer = null;
let loadMoreObserver = null;

function startAutoRefreshTimers() {
  if (statusTickTimer) clearInterval(statusTickTimer);
  statusTickTimer = setInterval(() => {
    if (!state.isRefreshing) updateRefreshStatusText();
  }, 30000);

  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  const mins = Math.max(5, Number(state.profile?.settings?.autoRefreshMins) || 15);
  autoRefreshTimer = setInterval(() => {
    if (!state.isRefreshing && document.visibilityState === 'visible') {
      triggerRefreshWithProgress(true);
    }
  }, mins * 60000);
}

function getMemoizedIntel(combined) {
  const key = `${state.articles.length}:${state.socialPosts.length}:${state.lastUpdatedAt}`;
  if (state.intelCache.key === key && state.intelCache.value) {
    return state.intelCache.value;
  }
  const val = extractTrendingIntelligence(combined);
  state.intelCache = { key, value: val };
  return val;
}

function announce(msg) {
  const el = document.getElementById('liveAnnouncer');
  if (!el || !msg) return;
  el.textContent = '';
  requestAnimationFrame(() => {
    el.textContent = msg;
  });
}

function showStatusBanner(msg, isError = false) {
  announce(msg);
  let banner = document.getElementById('statusBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'statusBanner';
    els.subViewContainer.parentNode.insertBefore(banner, els.subViewContainer);
  }
  banner.className = `status-banner${isError ? ' error' : ''}`;
  banner.textContent = '';

  const span = document.createElement('span');
  span.textContent = msg;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-sm';
  closeBtn.setAttribute('aria-label', 'Dismiss');
  closeBtn.innerHTML = iconHtml('close');
  closeBtn.addEventListener('click', () => banner.remove());

  banner.append(span, closeBtn);
}

async function triggerRefreshWithProgress(quiet = false) {
  if (!els.refreshBtn || state.isRefreshing) return;
  state.isRefreshing = true;
  if (!quiet) {
    els.refreshBtn.disabled = true;
    els.refreshBtn.textContent = 'Updating...';
  }
  updateRefreshStatusText(quiet ? 'Auto-updating...' : 'Updating...');
  const prevCount = state.articles.length;
  try {
    await fetch('/api/refresh', { method: 'POST' });
    const poll = setInterval(async () => {
      try {
        const res = await fetch('/api/refresh-status');
        const st = await res.json();
        if (st.running) {
          const msg = `Updating ${st.completed}/${st.total}`;
          if (!quiet) els.refreshBtn.textContent = msg;
          updateRefreshStatusText(quiet ? `Auto-${msg.toLowerCase()}` : msg);
        } else {
          clearInterval(poll);
          state.isRefreshing = false;
          state.lastUpdatedAt = Date.now();
          if (!quiet) {
            els.refreshBtn.disabled = false;
            els.refreshBtn.innerHTML = `${iconHtml('refresh')}<span>Refresh</span>`;
          }
          await loadArticles();
          updateRefreshStatusText();
          const diff = Math.max(0, state.articles.length - prevCount);
          if (!quiet && diff > 0) showStatusBanner(`${diff} new articles loaded`);
          renderAll();
        }
      } catch {
        clearInterval(poll);
        state.isRefreshing = false;
        if (!quiet) {
          els.refreshBtn.disabled = false;
          els.refreshBtn.innerHTML = `${iconHtml('refresh')}<span>Refresh</span>`;
        }
        updateRefreshStatusText();
      }
    }, 800);
  } catch {
    state.isRefreshing = false;
    if (!quiet) {
      els.refreshBtn.disabled = false;
      els.refreshBtn.innerHTML = `${iconHtml('refresh')}<span>Refresh</span>`;
    }
    updateRefreshStatusText();
  }
}

function bindEvents() {
  window.addEventListener('hashchange', () => {
    parseHash();
    updateSectionBarActive();
    renderAll();
    window.scrollTo(0, 0);
  });

  window.addEventListener('scroll', updateReadingProgress, { passive: true });

  // Settings popover
  els.settingsToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = els.settingsPopover.classList.toggle('hidden');
    els.settingsToggleBtn.setAttribute('aria-expanded', String(!isHidden));
  });

  els.settingsPopover.querySelectorAll('[data-nav-close]').forEach((el) => {
    el.addEventListener('click', () => {
      els.settingsPopover.classList.add('hidden');
      els.settingsToggleBtn.setAttribute('aria-expanded', 'false');
    });
  });

  // More topics menu
  els.moreTopicsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const rect = els.moreTopicsBtn.getBoundingClientRect();
    els.moreTopicsMenu.style.top = `${rect.bottom + 4}px`;
    els.moreTopicsMenu.style.left = `${Math.min(rect.left, window.innerWidth - 252)}px`;
    const isHidden = els.moreTopicsMenu.classList.toggle('hidden');
    els.moreTopicsBtn.setAttribute('aria-expanded', String(!isHidden));
  });

  document.addEventListener('click', (e) => {
    if (!els.settingsPopover.contains(e.target) && e.target !== els.settingsToggleBtn) {
      els.settingsPopover.classList.add('hidden');
      els.settingsToggleBtn.setAttribute('aria-expanded', 'false');
    }
    if (!els.moreTopicsMenu.contains(e.target) && !els.moreTopicsBtn.contains(e.target)) {
      els.moreTopicsMenu.classList.add('hidden');
      els.moreTopicsBtn.setAttribute('aria-expanded', 'false');
    }
    if (els.searchHelpPopover && !els.searchHelpPopover.contains(e.target) && e.target !== els.searchHelpBtn) {
      els.searchHelpPopover.classList.add('hidden');
      els.searchHelpBtn?.setAttribute('aria-expanded', 'false');
    }
  });

  if (els.searchHelpBtn && els.searchHelpPopover) {
    els.searchHelpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = els.searchHelpPopover.classList.toggle('hidden');
      els.searchHelpBtn.setAttribute('aria-expanded', String(!isHidden));
    });
  }

  // Section bar tabs
  els.sectionBar.querySelectorAll('.section-tab[data-section], .section-tab[data-topic]').forEach((tab) => {
    tab.addEventListener('click', () => {
      if (tab.dataset.section === 'saved') {
        state.view = 'saved';
        window.location.hash = '#saved';
      } else if (tab.dataset.section === 'video') {
        state.view = 'video';
        window.location.hash = '#video';
      } else if (tab.dataset.section === 'today') {
        state.view = 'today';
        state.topic = 'all';
        state.topics = [];
        state.platforms = [];
        window.location.hash = '#today';
      } else if (tab.dataset.topic) {
        state.view = 'today';
        state.topic = tab.dataset.topic;
        state.topics = [];
        window.location.hash = '#today';
      }
      updateSectionBarActive();
      renderAll();
    });
  });

  els.refreshBtn.addEventListener('click', () => triggerRefreshWithProgress(false));
  let searchDebounceTimer = null;
  els.searchInput.addEventListener('input', (e) => {
    const val = e.target.value;
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      state.searchQuery = val;
      if (state.view === 'read') window.location.hash = '#today';
      else renderAll();
    }, 200);
  });
  els.regionFilter.addEventListener('change', (e) => { state.region = e.target.value; renderAll(); });
  els.langFilter.addEventListener('change', (e) => {
    state.lang = e.target.value;
    updateHeaderDate();
    applyUiTranslations();
    updateRefreshStatusText();
    renderAll();
  });
  els.timeFilter.addEventListener('change', (e) => { state.timeWindow = e.target.value; renderAll(); });
  els.sortSelect.addEventListener('change', (e) => { state.sort = e.target.value; renderAll(); });

  const cleanFeedBtn = document.getElementById('cleanFeedBtn');
  if (cleanFeedBtn) {
    cleanFeedBtn.addEventListener('click', () => {
      state.cleanFeed = !state.cleanFeed;
      cleanFeedBtn.classList.toggle('btn-accent', state.cleanFeed);
      cleanFeedBtn.setAttribute('aria-pressed', String(state.cleanFeed));
      cleanFeedBtn.textContent = state.cleanFeed ? 'Clean Feed: On' : 'Clean Feed: Off';
      renderAll();
    });
  }

  const hideReadBtn = document.getElementById('hideReadBtn');
  if (hideReadBtn) {
    hideReadBtn.addEventListener('click', () => {
      state.onlyUnread = !state.onlyUnread;
      if (state.profile?.settings) {
        state.profile.settings.hideRead = state.onlyUnread;
        saveProfile(state.profile);
      }
      applyAppearance();
      renderAll();
    });
  }

  els.themeSelect.addEventListener('change', (e) => {
    state.profile.settings.theme = e.target.value;
    saveProfile(state.profile);
    applyAppearance();
    if (state.view === 'read') renderAll();
  });

  els.layoutSelect.addEventListener('change', (e) => {
    state.profile.settings.layout = e.target.value;
    saveProfile(state.profile);
    applyAppearance();
    renderAll();
  });

  // Keyboard shortcuts: Ctrl+K / Cmd+K, Esc, j, k, s
  const cmdPalette = initCommandPalette({
    getItems: () => buildPaletteItems({
      state,
      actions: {
        goSection: (view, topic) => {
          state.view = view;
          state.topic = topic;
          window.location.hash = view === 'today' ? '#today' : `#${view}`;
          updateSectionBarActive();
          renderAll();
        },
        goHash: (hash) => { window.location.hash = hash; },
        refresh: () => triggerRefreshWithProgress(),
        setTheme: (theme) => {
          state.profile.settings.theme = theme;
          saveProfile(state.profile);
          applyAppearance();
          if (state.view === 'read') renderAll();
        },
        setLang: (lang) => {
          state.lang = lang;
          if (els.langFilter) els.langFilter.value = lang;
          updateHeaderDate();
          renderAll();
        },
        toggleHideRead: () => {
          const btn = document.getElementById('hideReadBtn');
          if (btn) btn.click();
        },
        filterBySource: (sourceName) => {
          state.view = 'today';
          state.topic = 'all';
          state.searchQuery = `source:"${sourceName}"`;
          if (els.searchInput) els.searchInput.value = state.searchQuery;
          window.location.hash = '#today';
          updateSectionBarActive();
          renderAll();
        },
        openArticle: (art) => openArticleRoute(art),
      },
    }),
  });

  const cmdPaletteBtn = document.getElementById('cmdPaletteBtn');
  if (cmdPaletteBtn && cmdPalette) {
    cmdPaletteBtn.addEventListener('click', () => cmdPalette.open());
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdPalette) {
        if (cmdPalette.isOpen()) cmdPalette.close();
        else cmdPalette.open();
      }
      return;
    }

    const tag = (e.target?.tagName || '').toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

    if (e.key === 'Escape') {
      els.settingsPopover.classList.add('hidden');
      els.moreTopicsMenu.classList.add('hidden');
      els.searchHelpPopover?.classList.add('hidden');
      els.searchHelpBtn?.setAttribute('aria-expanded', 'false');
      if (state.view === 'read') {
        window.location.hash = state.prevViewHash || '#today';
      }
      return;
    }

    if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'j' || e.key === 'k') {
      const list = state.lastRenderedItems;
      if (!list.length) return;
      if (state.view === 'read' && state.activeArticleId) {
        const idx = list.findIndex((a) => a.id === state.activeArticleId);
        const nextIdx = e.key === 'j' ? idx + 1 : idx - 1;
        if (nextIdx >= 0 && nextIdx < list.length) {
          openArticleRoute(list[nextIdx]);
        }
      } else if (state.view === 'today' || state.view === 'saved') {
        openArticleRoute(list[0]);
      }
    } else if (e.key === 's' && state.view === 'read' && state.activeArticleId) {
      const art = findArticleById(state.activeArticleId);
      if (art) toggleBookmark(art);
    }
  });
}

function toggleBookmark(art) {
  const exists = state.profile.bookmarks.some((b) => b.id === art.id);
  state.profile.bookmarks = exists
    ? state.profile.bookmarks.filter((b) => b.id !== art.id)
    : [art, ...state.profile.bookmarks];
  saveProfile(state.profile);
  applyAppearance();
  renderAll();
}

function saveBookmarkNote(articleId, note) {
  const idx = (state.profile.bookmarks || []).findIndex((b) => b.id === articleId);
  if (idx === -1) return;
  state.profile.bookmarks[idx] = { ...state.profile.bookmarks[idx], note };
  saveProfile(state.profile);
}

function exportSavedJson() {
  const blob = new Blob([JSON.stringify(state.profile.bookmarks || [], null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'pulse-saved-articles.json';
  a.click();
}

async function loadSources() {
  const res = await fetch('/api/sources');
  state.sources = await res.json();
}

async function loadArticles(append = false) {
  const cursorParam = append && state.nextCursor !== null ? `&cursor=${state.nextCursor}` : '';
  const res = await fetch(`/api/articles?limit=60${cursorParam}`);
  const data = await res.json();
  const incoming = data.articles || [];
  state.articles = append ? [...state.articles, ...incoming] : incoming;
  state.nextCursor = data.nextCursor ?? null;
  state.hasMore = Boolean(data.hasMore);
  state.totalArticles = data.total ?? state.articles.length;
}

async function loadSocial() {
  const res = await fetch('/api/social');
  const data = await res.json();
  state.socialPosts = data.posts || [];
}

async function loadGoogleTrends(geo) {
  const res = await fetch(`/api/trends/google?geo=${geo}`);
  const data = await res.json();
  state.googleTrends = data.trends || [];
}

async function renderReaderView() {
  els.subViewContainer.textContent = '';
  els.feedContainer.classList.add('hidden');
  els.readerContainer.classList.remove('hidden');
  const loadMoreWrap = document.getElementById('loadMoreWrap');
  if (loadMoreWrap) loadMoreWrap.textContent = '';

  const art = findArticleById(state.activeArticleId);
  if (!art) {
    els.readerContainer.innerHTML = `<div class="reader-page"><p>Article not found.</p><a href="#today" class="btn btn-sm">Back to Front Page</a></div>`;
    return;
  }

  markArticleVisited(art.id);

  const list = state.lastRenderedItems.length ? state.lastRenderedItems : state.articles;
  const idx = list.findIndex((a) => a.id === art.id);
  const prevArticle = idx > 0 ? list[idx - 1] : null;
  const nextArticle = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const isBookmarked = (state.profile.bookmarks || []).some((b) => b.id === art.id);

  const renderWithExtracted = (extracted) => {
    renderReaderPage(els.readerContainer, {
      article: art,
      extracted,
      isBookmarked,
      settings: state.profile.settings,
      prevArticle,
      nextArticle,
      onBack: () => { window.location.hash = state.prevViewHash || '#today'; },
      onToggleBookmark: () => toggleBookmark(art),
      onSaveNote: saveBookmarkNote,
      uiLang: getUiLang(state.lang),
      onFontSize: (step) => {
        state.profile.settings.fontSize = step;
        saveProfile(state.profile);
        const bodyEl = els.readerContainer.querySelector('.reader-body');
        if (bodyEl) bodyEl.dataset.fontStep = step;
        renderWithExtracted(extracted);
      },
      onFontPair: (pair) => {
        state.profile.settings.fontPair = pair;
        saveProfile(state.profile);
        renderWithExtracted(extracted);
      },
      onTheme: (nextTheme) => {
        state.profile.settings.theme = nextTheme;
        saveProfile(state.profile);
        applyAppearance();
        renderWithExtracted(extracted);
      },
      onTranslate: async (targetLang, bodyEl, selEl) => {
        if (targetLang === 'off') {
          renderWithExtracted(extracted);
          return;
        }
        selEl.disabled = true;
        const paragraphs = Array.from(bodyEl.querySelectorAll('p, h2, h3, li, blockquote'));
        const texts = paragraphs.length ? paragraphs.map((p) => p.textContent) : [bodyEl.textContent];
        const joined = texts.join('\n\n');
        const translated = await translateTextApi(joined, targetLang);
        const parts = translated.split(/\n{2,}/);
        bodyEl.dir = targetLang === 'ar' ? 'rtl' : 'ltr';
        bodyEl.lang = targetLang;
        bodyEl.textContent = '';
        parts.forEach((part) => {
          const p = document.createElement('p');
          p.dir = 'auto';
          p.textContent = part.trim();
          bodyEl.appendChild(p);
        });
        selEl.disabled = false;
      },
      onNavigate: (targetArt) => openArticleRoute(targetArt),
    });
    updateReadingProgress();
  };

  // Render immediately with summary, then hydrate with /api/read
  renderWithExtracted(null);
  try {
    const extracted = await fetchFullArticle(art.url);
    if (state.view === 'read' && state.activeArticleId === art.id) {
      renderWithExtracted(extracted);
    }
  } catch {
    // Keep summary fallback
  }
}

function renderAll() {
  const pageTitle = document.getElementById('pageTitle');
  if (pageTitle) {
    pageTitle.classList.toggle('hidden', state.view === 'read');
    pageTitle.textContent = `Pulse — ${state.view === 'today' ? t('frontPage', getUiLang(state.lang)) : state.view}`;
  }
  if (state.view === 'read') {
    renderReaderView();
    return;
  }

  els.progressTrack.classList.add('hidden');
  els.readerContainer.classList.add('hidden');
  els.subViewContainer.textContent = '';
  els.feedContainer.classList.remove('hidden');

  const combined = [...state.articles, ...state.socialPosts];

  if (state.view === 'trends') {
    const intel = getMemoizedIntel(combined);
    els.feedContainer.classList.add('hidden');
    renderTrendsView(els.subViewContainer, {
      intel,
      googleTrends: state.googleTrends,
      geo: state.geo,
      onGeoChange: async (g) => { state.geo = g; await loadGoogleTrends(g); renderAll(); },
      onSelectTerm: (term) => {
        state.view = 'today';
        state.searchQuery = term;
        els.searchInput.value = term;
        window.location.hash = '#today';
        renderAll();
      },
    });
    return;
  }

  if (state.view === 'settings') {
    els.feedContainer.classList.add('hidden');
    renderSettingsView(els.subViewContainer, {
      sources: state.sources,
      profile: state.profile,
      onSaveProfile: (p) => { saveProfile(p); renderAll(); },
      onTestSource: async (id, btn) => {
        btn.textContent = '...';
        const r = await fetch(`/api/sources/test?id=${encodeURIComponent(id)}`).then((x) => x.json());
        const s = state.sources.find((x) => x.id === id);
        if (s) s.health = r;
        btn.textContent = r.status === 'ok' ? `${r.latencyMs}ms` : 'ERR';
        renderAll();
      },
      onToggleSource: async (id) => {
        const s = state.sources.find((x) => x.id === id);
        if (!s) return;
        s.enabled = s.enabled === false;
        await fetch('/api/sources', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
        renderAll();
      },
      onMuteSource: (id) => {
        const s = state.sources.find((x) => x.id === id);
        if (!s) return;
        const nameLower = (s.name || '').toLowerCase();
        const idLower = String(s.id || '').toLowerCase();
        const current = state.profile.mutedSources || [];
        const isMuted = current.some((m) => m.toLowerCase() === nameLower || m.toLowerCase() === idLower);
        state.profile.mutedSources = isMuted
          ? current.filter((m) => m.toLowerCase() !== nameLower && m.toLowerCase() !== idLower)
          : [...current, s.name];
        saveProfile(state.profile);
        renderAll();
      },
      onSetPriority: async (id, priority) => {
        const s = state.sources.find((x) => x.id === id);
        if (!s) return;
        s.priority = priority;
        await fetch('/api/sources', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id, priority }) });
        renderAll();
      },
      onDeleteSource: async (id) => {
        await fetch(`/api/sources?id=${id}`, { method: 'DELETE' });
        await loadSources();
        renderAll();
      },
      onExportOpml: () => {
        const blob = new Blob([exportOpml(state.sources)], { type: 'text/xml' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'pulse.opml';
        a.click();
      },
      onExportSavedJson: exportSavedJson,
    });
    return;
  }

  if (state.view === 'social') {
    renderSocialHeader(els.subViewContainer, {
      activePlatform: state.platform,
      onPlatform: (p) => { state.platform = p; renderAll(); },
      onQuickAdd: async (type, val) => {
        if (type === 'telegram') {
          const ch = val.replace(/^@/, '');
          const d = await fetch(`/api/telegram?channel=${encodeURIComponent(ch)}`).then((r) => r.json());
          state.socialPosts = [...(d.posts || []), ...state.socialPosts];
          renderAll();
        } else {
          const url = type === 'reddit'
            ? `https://www.reddit.com/${val.replace(/^\/?/, '')}/.rss`
            : type === 'youtube'
              ? `https://www.youtube.com/feeds/videos.xml?channel_id=${val}`
              : val;
          await fetch('/api/sources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: val, url, topic: 'social', platform: type }) });
          await loadSources();
          renderAll();
        }
      },
    });
  }

  const pool = state.view === 'social'
    ? combined.filter((a) => a.platform !== 'news')
    : state.view === 'video'
      ? combined.filter((a) => Boolean(a.videoId) || a.platform === 'youtube')
      : state.view === 'saved'
        ? (state.profile.bookmarks || [])
        : combined;

  const filtered = applyFiltersAndSort(pool, state, state.profile, null);
  state.lastRenderedItems = filtered;
  renderHiddenNoisyButton(filtered._hiddenNoisy || []);
  renderActiveFiltersBar();

  const readSet = new Set(state.profile.readHistory || []);
  const uiLang = getUiLang(state.lang);

  if (state.view === 'today' && state.topic === 'all' && !state.searchQuery) {
    const todayKey = new Date().toISOString().slice(0, 10);
    const collapsedDate = localStorage.getItem('pulse_morning_collapsed_date');
    const isCollapsed = collapsedDate === todayKey;
    const morningStories = selectMorningEditionStories(combined, state.sources, 10);
    renderMorningEdition(els.subViewContainer, morningStories, {
      readSet,
      isCollapsed,
      uiLang,
      onToggleCollapse: () => {
        if (localStorage.getItem('pulse_morning_collapsed_date') === todayKey) {
          localStorage.removeItem('pulse_morning_collapsed_date');
        } else {
          localStorage.setItem('pulse_morning_collapsed_date', todayKey);
        }
        renderAll();
      },
      onOpen: openArticleRoute,
    });
  }

  if (state.view === 'saved') {
    renderSavedHeader(els.subViewContainer, {
      count: (state.profile.bookmarks || []).length,
      onExportJson: exportSavedJson,
      uiLang,
    });
  }

  renderFeed(els.feedContainer, state.lastRenderedItems, {
    layout: state.view === 'saved' ? 'list' : normalizeLayout(state.profile.settings?.layout),
    readSet,
    showThumbnails: state.profile.settings?.showThumbnails !== false,
    autoRtl: state.profile.settings?.autoRtl !== false,
    lastVisitAt: state.lastVisitAt,
    onOpen: openArticleRoute,
    isSavedView: state.view === 'saved',
    onSaveNote: saveBookmarkNote,
    uiLang,
  });

  let loadMoreWrap = document.getElementById('loadMoreWrap');
  if (!loadMoreWrap) {
    loadMoreWrap = document.createElement('div');
    loadMoreWrap.id = 'loadMoreWrap';
    loadMoreWrap.className = 'load-more-wrap';
    els.feedContainer.parentNode.appendChild(loadMoreWrap);
  }
  if (loadMoreObserver) {
    loadMoreObserver.disconnect();
    loadMoreObserver = null;
  }

  if (state.hasMore && state.view !== 'saved') {
    loadMoreWrap.innerHTML = `<div id="scrollSentinel" class="scroll-sentinel"><button id="loadMoreBtn" class="btn btn-sm" type="button">Load more (${state.articles.length}/${state.totalArticles})</button></div>`;
    const loadNext = async () => {
      if (state.isLoadingMore || !state.hasMore) return;
      state.isLoadingMore = true;
      const btn = loadMoreWrap.querySelector('#loadMoreBtn');
      if (btn) btn.textContent = 'Loading...';
      try {
        await loadArticles(true);
        renderAll();
      } finally {
        state.isLoadingMore = false;
      }
    };
    loadMoreWrap.querySelector('#loadMoreBtn').addEventListener('click', loadNext);
    const sentinel = loadMoreWrap.querySelector('#scrollSentinel');
    if (sentinel && 'IntersectionObserver' in window) {
      loadMoreObserver = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadNext();
        }
      }, { rootMargin: '250px' });
      loadMoreObserver.observe(sentinel);
    }
  } else {
    loadMoreWrap.textContent = '';
  }
}

function renderHiddenNoisyButton(hiddenNoisy) {
  const btn = document.getElementById('hiddenNoisyBtn');
  if (!btn) return;
  if (!hiddenNoisy.length) {
    btn.classList.add('hidden');
    return;
  }
  btn.classList.remove('hidden');
  btn.textContent = `Hidden: ${hiddenNoisy.length}`;
  btn.onclick = () => {
    state.allowedNoiseIds.push(...hiddenNoisy.map((a) => a.id));
    renderAll();
  };
}

function renderActiveFiltersBar() {
  const bar = document.getElementById('activeFiltersBar');
  if (!bar) return;
  const chips = [];
  if (state.topic !== 'all') chips.push({ key: 'topic', label: `Section: ${state.topic}` });
  if (state.topics.length) chips.push({ key: 'topics', label: `Topics: ${state.topics.join(', ')}` });
  if (state.region !== 'all') chips.push({ key: 'region', label: `Region: ${state.region}` });
  if (state.lang !== 'all') chips.push({ key: 'lang', label: `Lang: ${state.lang}` });
  if (state.timeWindow !== 'all') chips.push({ key: 'timeWindow', label: `Time: ${state.timeWindow}` });
  if (state.platform !== 'all') chips.push({ key: 'platform', label: `Platform: ${state.platform}` });
  if (state.platforms.length) chips.push({ key: 'platforms', label: `Platforms: ${state.platforms.join(', ')}` });
  if (state.searchQuery) chips.push({ key: 'searchQuery', label: `Search: "${state.searchQuery}"` });

  if (chips.length === 0) {
    bar.classList.add('hidden');
    bar.textContent = '';
    return;
  }

  bar.classList.remove('hidden');
  bar.textContent = '';

  chips.forEach((c) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-chip';
    btn.innerHTML = `<span>${esc(c.label)}</span>${iconHtml('close')}`;
    btn.addEventListener('click', () => {
      if (c.key === 'searchQuery') { state.searchQuery = ''; els.searchInput.value = ''; }
      else if (c.key === 'topics') { state.topics = []; }
      else if (c.key === 'platforms') { state.platforms = []; }
      else if (c.key === 'region') { state.region = 'all'; els.regionFilter.value = 'all'; }
      else if (c.key === 'lang') { state.lang = 'all'; els.langFilter.value = 'all'; }
      else if (c.key === 'timeWindow') { state.timeWindow = 'all'; els.timeFilter.value = 'all'; }
      else { state[c.key] = 'all'; }
      updateSectionBarActive();
      renderAll();
    });
    bar.appendChild(btn);
  });

  const saveViewBtn = document.createElement('button');
  saveViewBtn.type = 'button';
  saveViewBtn.id = 'saveViewBtn';
  saveViewBtn.className = 'btn btn-sm';
  saveViewBtn.textContent = 'Save current filters as view';
  saveViewBtn.addEventListener('click', () => {
    const existingForm = bar.querySelector('.save-view-inline');
    if (existingForm) {
      existingForm.remove();
      return;
    }
    const form = document.createElement('form');
    form.className = 'flex-row save-view-inline';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'input';
    inp.placeholder = 'View name...';
    inp.setAttribute('aria-label', 'View name');
    const sub = document.createElement('button');
    sub.type = 'submit';
    sub.className = 'btn btn-primary btn-sm';
    sub.textContent = 'Save';
    form.append(inp, sub);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      saveCurrentFiltersAsView(inp.value);
      form.remove();
    });
    bar.appendChild(form);
    inp.focus();
  });
  bar.appendChild(saveViewBtn);

  const clearAll = document.createElement('button');
  clearAll.type = 'button';
  clearAll.className = 'btn btn-sm';
  clearAll.textContent = 'Clear filters';
  clearAll.addEventListener('click', () => {
    state.topic = 'all';
    state.topics = [];
    state.region = 'all';
    state.lang = 'all';
    state.timeWindow = 'all';
    state.platform = 'all';
    state.platforms = [];
    state.searchQuery = '';
    els.searchInput.value = '';
    els.regionFilter.value = 'all';
    els.langFilter.value = 'all';
    els.timeFilter.value = 'all';
    updateSectionBarActive();
    renderAll();
  });
  bar.appendChild(clearAll);
}
