/**
 * js/app.js — Pulse V4 Main Application Orchestrator
 */

import { TOPICS } from './feeds.js';
import { loadProfile, saveProfile, exportOpml, parseOpml } from './storage.js';
import { extractTrendingIntelligence } from './trends.js';
import { SMART_VIEWS, applyFiltersAndSort } from './filters.js';
import { fetchFullArticle, translateTextApi } from './reader.js';
import { createCard, renderTrendsView, renderSocialHeader, renderSettingsView, renderAnalytics, esc } from './ui.js';

const state = {
  view: 'today',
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
  region: 'all',
  lang: 'all',
  timeWindow: 'all',
  platform: 'all',
  sort: 'trending',
  searchQuery: '',
  cleanFeed: true,
  allowedNoiseIds: [],
  activeArticle: null,
};

const els = {
  feedContainer: document.getElementById('feedContainer'),
  subViewContainer: document.getElementById('subViewContainer'),
  trendsTicker: document.getElementById('trendsTicker'),
  smartViewsList: document.getElementById('smartViewsList'),
  savedCount: document.getElementById('savedCount'),
  searchInput: document.getElementById('searchInput'),
  regionFilter: document.getElementById('regionFilter'),
  langFilter: document.getElementById('langFilter'),
  timeFilter: document.getElementById('timeFilter'),
  sortSelect: document.getElementById('sortSelect'),
  layoutSelect: document.getElementById('layoutSelect'),
  themeSelect: document.getElementById('themeSelect'),
  refreshBtn: document.getElementById('refreshBtn'),
  readerModal: document.getElementById('readerModal'),
  modalMeta: document.getElementById('modalMeta'),
  modalBody: document.getElementById('modalBody'),
  modalOpenLink: document.getElementById('modalOpenLink'),
  cmdModal: document.getElementById('cmdModal'),
  cmdInput: document.getElementById('cmdInput'),
  cmdResults: document.getElementById('cmdResults'),
  analyticsModal: document.getElementById('analyticsModal'),
  analyticsBody: document.getElementById('analyticsBody'),
};

document.addEventListener('DOMContentLoaded', async () => {
  state.profile = await loadProfile();
  applyAppearance();
  renderSmartViews();
  const initialHash = (window.location.hash || '#today').replace('#', '');
  if (['today', 'trends', 'social', 'topics', 'saved', 'settings'].includes(initialHash)) {
    state.view = initialHash;
    document.querySelectorAll('#mainNav .nav-item').forEach((n) => n.classList.toggle('active', n.dataset.view === state.view));
  }
  bindEvents();
  initContextBar();
  const results = await Promise.allSettled([loadSources(), loadArticles(), loadSocial(), loadGoogleTrends(state.geo)]);
  if (results.some((r) => r.status === 'rejected')) {
    showStatusBanner('Some feeds could not be loaded. Showing cached data.', true);
  }
  if (state.articles.length === 0) {
    triggerRefreshWithProgress();
  }
  renderAll();
});

function showStatusBanner(msg, isError = false) {
  let banner = document.getElementById('statusBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'statusBanner';
    els.subViewContainer.parentNode.insertBefore(banner, els.subViewContainer);
  }
  banner.className = `status-banner${isError ? ' error' : ''}`;
  banner.innerHTML = `<span>${esc(msg)}</span><button class="btn btn-sm" type="button" onclick="this.parentElement.remove()">✕</button>`;
}

async function triggerRefreshWithProgress() {
  els.refreshBtn.disabled = true;
  els.refreshBtn.innerHTML = '<span class="spinner"></span> Refreshing...';
  const prevCount = state.articles.length;
  try {
    await fetch('/api/refresh', { method: 'POST' });
    const poll = setInterval(async () => {
      try {
        const res = await fetch('/api/refresh-status');
        const st = await res.json();
        if (st.running) {
          els.refreshBtn.innerHTML = `<span class="spinner"></span> ${st.completed}/${st.total}`;
        } else {
          clearInterval(poll);
          els.refreshBtn.disabled = false;
          els.refreshBtn.textContent = '↻ Refresh';
          await loadArticles();
          const diff = Math.max(0, state.articles.length - prevCount);
          if (diff > 0) showStatusBanner(`✓ ${diff} new articles loaded`);
          renderAll();
        }
      } catch {
        clearInterval(poll);
        els.refreshBtn.disabled = false;
        els.refreshBtn.textContent = '↻ Refresh';
      }
    }, 800);
  } catch {
    els.refreshBtn.disabled = false;
    els.refreshBtn.textContent = '↻ Refresh';
  }
}

function initContextBar() {
  const bar = document.getElementById('contextBar');
  const toggleBtn = document.getElementById('contextBarToggleBtn');
  const closeBtn = document.getElementById('ctxCloseBtn');
  if (!bar || !toggleBtn) return;

  const updateClock = () => {
    const el = document.getElementById('ctxAlgiersClock');
    if (el) {
      const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' }).format(new Date());
      el.textContent = `🇩🇿 Algiers ${time}`;
    }
  };
  updateClock();
  setInterval(updateClock, 30000);

  const loadCtx = async () => {
    try {
      const res = await fetch('/api/context');
      const d = await res.json();
      const wEl = document.getElementById('ctxAlgiersWeather');
      const eurEl = document.getElementById('ctxEurDzd');
      const usdEl = document.getElementById('ctxUsdDzd');
      if (wEl && d.tempC !== null) wEl.textContent = `☀️ ${d.tempC}°C`;
      if (eurEl && d.eurDzd !== null) eurEl.textContent = `EUR/DZD ${d.eurDzd}`;
      if (usdEl && d.usdDzd !== null) usdEl.textContent = `USD/DZD ${d.usdDzd}`;
    } catch { /* ignore */ }
  };
  loadCtx();

  const toggle = () => bar.classList.toggle('hidden');
  toggleBtn.addEventListener('click', toggle);
  if (closeBtn) closeBtn.addEventListener('click', () => bar.classList.add('hidden'));
}

function applyAppearance() {
  const s = state.profile.settings || {};
  document.documentElement.setAttribute('data-theme', s.theme || 'obsidian');
  els.themeSelect.value = s.theme || 'obsidian';
  els.layoutSelect.value = s.layout || 'grid';
  els.feedContainer.className = s.layout === 'list' ? 'feed-list' : s.layout === 'masonry' ? 'feed-masonry' : s.layout === 'newspaper' ? 'feed-newspaper' : 'feed-grid';
  els.savedCount.textContent = String((state.profile.bookmarks || []).length);
}

function bindEvents() {
  window.addEventListener('hashchange', () => {
    state.view = (window.location.hash || '#today').replace('#', '');
    document.querySelectorAll('#mainNav .nav-item').forEach((n) => n.classList.toggle('active', n.dataset.view === state.view));
    renderAll();
  });

  els.refreshBtn.addEventListener('click', () => triggerRefreshWithProgress());

  els.searchInput.addEventListener('input', (e) => { state.searchQuery = e.target.value; renderAll(); });
  els.regionFilter.addEventListener('change', (e) => { state.region = e.target.value; renderAll(); });
  els.langFilter.addEventListener('change', (e) => { state.lang = e.target.value; renderAll(); });
  els.timeFilter.addEventListener('change', (e) => { state.timeWindow = e.target.value; renderAll(); });
  els.sortSelect.addEventListener('change', (e) => { state.sort = e.target.value; renderAll(); });

  const cleanFeedBtn = document.getElementById('cleanFeedBtn');
  if (cleanFeedBtn) {
    cleanFeedBtn.addEventListener('click', () => {
      state.cleanFeed = !state.cleanFeed;
      cleanFeedBtn.classList.toggle('btn-primary', state.cleanFeed);
      cleanFeedBtn.setAttribute('aria-pressed', String(state.cleanFeed));
      renderAll();
    });
  }

  els.themeSelect.addEventListener('change', (e) => {
    state.profile.settings.theme = e.target.value;
    saveProfile(state.profile);
    applyAppearance();
  });

  els.layoutSelect.addEventListener('change', (e) => {
    state.profile.settings.layout = e.target.value;
    saveProfile(state.profile);
    applyAppearance();
  });

  document.getElementById('closeReaderBtn').addEventListener('click', () => els.readerModal.classList.add('hidden'));
  document.getElementById('modalReadFullBtn').addEventListener('click', async () => {
    if (!state.activeArticle) return;
    const data = await fetchFullArticle(state.activeArticle.url);
    if (data.paragraphs?.length) {
      els.modalBody.innerHTML = `<h2>${esc(data.title)}</h2>` + data.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('');
    }
  });
  document.getElementById('modalTranslateBtn').addEventListener('click', async () => {
    if (!state.activeArticle) return;
    const t = await translateTextApi(els.modalBody.innerText, 'ar');
    els.modalBody.dir = 'rtl';
    els.modalBody.innerHTML = `<p class="pre-line">${esc(t)}</p>`;
  });
  document.getElementById('modalBookmarkBtn').addEventListener('click', () => {
    if (!state.activeArticle) return;
    const exists = state.profile.bookmarks.some((b) => b.id === state.activeArticle.id);
    state.profile.bookmarks = exists
      ? state.profile.bookmarks.filter((b) => b.id !== state.activeArticle.id)
      : [state.activeArticle, ...state.profile.bookmarks];
    saveProfile(state.profile);
    applyAppearance();
  });

  document.getElementById('cmdPaletteBtn').addEventListener('click', () => els.cmdModal.classList.remove('hidden'));
  document.getElementById('analyticsBtn').addEventListener('click', () => {
    renderAnalytics(els.analyticsBody, state.articles);
    els.analyticsModal.classList.remove('hidden');
  });
  document.getElementById('closeAnalyticsBtn').addEventListener('click', () => els.analyticsModal.classList.add('hidden'));

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      els.cmdModal.classList.toggle('hidden');
      els.cmdInput.focus();
    } else if (e.key === 'Escape') {
      els.readerModal.classList.add('hidden');
      els.cmdModal.classList.add('hidden');
      els.analyticsModal.classList.add('hidden');
    }
  });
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

function renderSmartViews() {
  els.smartViewsList.innerHTML = SMART_VIEWS.map((v) => `<button class="btn btn-sm smart-view-btn" data-sv="${v.id}">${v.name}</button>`).join('');
  els.smartViewsList.querySelectorAll('[data-sv]').forEach((b) => {
    b.addEventListener('click', () => {
      const sv = SMART_VIEWS.find((x) => x.id === b.dataset.sv);
      if (!sv) return;
      state.topic = sv.filters.topic || 'all';
      state.sort = sv.filters.sort || 'trending';
      state.view = 'today';
      renderAll();
    });
  });
}



function openReader(art) {
  state.activeArticle = art;
  els.modalMeta.textContent = `${art.source} · ${new Date(art.publishedAt).toLocaleString()}`;
  els.modalOpenLink.href = art.url;
  els.modalBody.dir = art.lang === 'ar' ? 'rtl' : 'ltr';
  els.modalBody.innerHTML = `
    ${art.videoId ? `<iframe class="reader-video-frame" src="https://www.youtube-nocookie.com/embed/${art.videoId}" allowfullscreen></iframe>` : ''}
    <h2 class="m-0">${esc(art.title)}</h2>
    <p class="leading-relaxed">${esc(art.summary || '')}</p>
  `;
  els.readerModal.classList.remove('hidden');
}

function renderAll() {
  const combined = [...state.articles, ...state.socialPosts];
  const intel = extractTrendingIntelligence(combined);
  els.trendsTicker.innerHTML = intel.topWords.slice(0, 10).map((w) => `<button class="trend-pill" data-tk="${esc(w.label)}">🔥 ${esc(w.label)}</button>`).join('');
  els.trendsTicker.querySelectorAll('[data-tk]').forEach((b) => b.addEventListener('click', () => {
    state.searchQuery = b.dataset.tk;
    els.searchInput.value = b.dataset.tk;
    renderAll();
  }));

  els.subViewContainer.innerHTML = '';
  els.feedContainer.classList.remove('hidden');

  if (state.view === 'trends') {
    renderTrendsView(els.subViewContainer, {
      intel,
      googleTrends: state.googleTrends,
      geo: state.geo,
      onGeoChange: async (g) => { state.geo = g; await loadGoogleTrends(g); renderAll(); },
      onSelectTerm: (term) => { state.view = 'today'; state.searchQuery = term; els.searchInput.value = term; renderAll(); },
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
        const r = await fetch(`/api/sources/test?id=${id}`).then((x) => x.json());
        btn.textContent = r.status === 'ok' ? `${r.latencyMs}ms` : 'ERR';
      },
      onToggleSource: async (id) => {
        const s = state.sources.find((x) => x.id === id);
        if (!s) return;
        s.enabled = s.enabled === false;
        await fetch('/api/sources', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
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
        a.download = 'pulse-v4.opml';
        a.click();
      },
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
          const url = type === 'reddit' ? `https://www.reddit.com/${val.replace(/^\/?/, '')}/.rss` : type === 'youtube' ? `https://www.youtube.com/feeds/videos.xml?channel_id=${val}` : val;
          await fetch('/api/sources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: val, url, topic: 'social', platform: type }) });
          await loadSources();
          renderAll();
        }
      },
    });
  } else if (state.view === 'topics') {
    els.subViewContainer.innerHTML = `<div class="flex-row-sm mb-md">${TOPICS.map((t) => `<button class="trend-pill ${state.topic === t.id ? 'active' : ''}" data-tp="${t.id}">${t.label}</button>`).join('')}</div>`;
    els.subViewContainer.querySelectorAll('[data-tp]').forEach((b) => b.addEventListener('click', () => { state.topic = b.dataset.tp; renderAll(); }));
  }

  const pool = state.view === 'social' ? combined.filter((a) => a.platform !== 'news') : state.view === 'saved' ? state.profile.bookmarks : combined;
  const filtered = applyFiltersAndSort(pool, state, state.profile, null);
  renderHiddenNoisyButton(filtered._hiddenNoisy || []);
  renderActiveFiltersBar();
  els.feedContainer.innerHTML = '';
  const watch = (state.profile.watchlist || []).map((w) => w.toLowerCase());

  filtered.slice(0, 120).forEach((art) => {
    const isWatchlist = watch.some((w) => `${art.title} ${art.summary || ''}`.toLowerCase().includes(w));
    els.feedContainer.appendChild(createCard(art, {
      clusterSize: art.clusterSize || 1,
      isWatchlist,
      showThumbnails: state.profile.settings?.showThumbnails !== false,
      autoRtl: state.profile.settings?.autoRtl !== false,
      onOpen: openReader,
    }));
  });

  let loadMoreWrap = document.getElementById('loadMoreWrap');
  if (!loadMoreWrap) {
    loadMoreWrap = document.createElement('div');
    loadMoreWrap.id = 'loadMoreWrap';
    loadMoreWrap.className = 'load-more-wrap';
    els.feedContainer.parentNode.appendChild(loadMoreWrap);
  }
  if (state.hasMore && state.view !== 'saved') {
    loadMoreWrap.innerHTML = `<button id="loadMoreBtn" class="btn btn-primary" type="button">Load More (${state.articles.length}/${state.totalArticles})</button>`;
    loadMoreWrap.querySelector('#loadMoreBtn').addEventListener('click', async () => {
      await loadArticles(true);
      renderAll();
    });
  } else {
    loadMoreWrap.innerHTML = '';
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
  btn.textContent = `Hidden: ${hiddenNoisy.length} noisy`;
  btn.onclick = () => {
    const body = hiddenNoisy.slice(0, 30).map((a) => `
      <div class="noisy-row">
        <div>
          <div class="noisy-title" dir="auto">${esc(a.title)}</div>
          <div class="text-xs-muted">${esc(a.sourceName || a.source)} · ${esc(a.noiseReason || 'Low signal')}</div>
        </div>
        <button class="btn btn-sm" data-allow-noise="${a.id}">Allow Anyway</button>
      </div>
    `).join('');
    els.analyticsBody.innerHTML = `<h3>🛡️ Hidden Noisy Items (${hiddenNoisy.length})</h3>${body}`;
    els.analyticsModal.classList.remove('hidden');
    els.analyticsBody.querySelectorAll('[data-allow-noise]').forEach((b) => {
      b.addEventListener('click', () => {
        state.allowedNoiseIds.push(b.dataset.allowNoise);
        b.closest('div').remove();
        renderAll();
      });
    });
  };
}

function renderActiveFiltersBar() {
  const bar = document.getElementById('activeFiltersBar');
  if (!bar) return;
  const chips = [];
  if (state.topic !== 'all') chips.push({ key: 'topic', label: `Category: ${state.topic}` });
  if (state.region !== 'all') chips.push({ key: 'region', label: `Region: ${state.region}` });
  if (state.lang !== 'all') chips.push({ key: 'lang', label: `Lang: ${state.lang}` });
  if (state.timeWindow !== 'all') chips.push({ key: 'timeWindow', label: `Time: ${state.timeWindow}` });
  if (state.platform !== 'all') chips.push({ key: 'platform', label: `Platform: ${state.platform}` });
  if (state.searchQuery) chips.push({ key: 'searchQuery', label: `Search: "${state.searchQuery}"` });

  if (chips.length === 0) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }

  bar.classList.remove('hidden');
  bar.innerHTML = `
    ${chips.map((c) => `<button class="trend-pill active" data-clear-filter="${c.key}">${esc(c.label)} ✕</button>`).join('')}
    <button id="removeAllFiltersBtn" class="btn btn-sm btn-primary" type="button">🧹 Remove All Filters (${chips.length})</button>
  `;
  bar.querySelectorAll('[data-clear-filter]').forEach((b) => {
    b.addEventListener('click', () => {
      const k = b.dataset.clearFilter;
      if (k === 'searchQuery') { state.searchQuery = ''; els.searchInput.value = ''; }
      else if (k === 'region') { state.region = 'all'; els.regionFilter.value = 'all'; }
      else if (k === 'lang') { state.lang = 'all'; els.langFilter.value = 'all'; }
      else if (k === 'timeWindow') { state.timeWindow = 'all'; els.timeFilter.value = 'all'; }
      else { state[k] = 'all'; }
      renderAll();
    });
  });
  bar.querySelector('#removeAllFiltersBtn').addEventListener('click', () => {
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
    renderAll();
    showStatusBanner('🧹 All filters cleared');
  });
}
