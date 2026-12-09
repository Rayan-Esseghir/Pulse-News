/**
 * js/ui.js — Editorial Newspaper UI, Clusters, Reader & Sub-Views
 */

import { TOPICS } from './feeds.js';
import { iconHtml } from './icons.js';
import { estimateReadTime, getYouTubeEmbedUrl, renderSafeHtmlToElement } from './reader.js';

export function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function relTime(ts) {
  if (!ts) return '';
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  return hr < 24 ? `${hr}h` : `${Math.floor(hr / 24)}d`;
}

function getInitials(name = '') {
  const words = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] || '?').slice(0, 2).toUpperCase();
}

function createMonogramTile(sourceName) {
  const tile = document.createElement('div');
  tile.className = 'monogram-tile';
  tile.textContent = getInitials(sourceName);
  return tile;
}

function createMediaBox(art, className) {
  const wrap = document.createElement('div');
  wrap.className = className;
  const sourceName = art.sourceName || art.source || '?';
  if (art.image) {
    const img = document.createElement('img');
    img.src = art.image;
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => {
      wrap.textContent = '';
      wrap.appendChild(createMonogramTile(sourceName));
    };
    wrap.appendChild(img);
  } else {
    wrap.appendChild(createMonogramTile(sourceName));
  }
  return wrap;
}

function createMetaEl(art, isVisited) {
  const meta = document.createElement('div');
  meta.className = 'story-meta';

  if (!isVisited) {
    const dot = document.createElement('span');
    dot.className = 'unread-dot';
    dot.setAttribute('aria-label', 'Unread');
    meta.appendChild(dot);
  }

  const src = document.createElement('span');
  src.className = 'story-source';
  src.textContent = art.sourceName || art.source || 'Unknown';
  meta.appendChild(src);

  const time = document.createElement('time');
  time.className = 'meta-time';
  if (art.publishedAt) time.dateTime = new Date(art.publishedAt).toISOString();
  time.textContent = `${relTime(art.publishedAt)}${art.dateEstimated || art.dateApprox ? ' ~' : ''}`;
  meta.appendChild(time);

  if (art.topic) {
    const topicEl = document.createElement('span');
    topicEl.textContent = art.topic;
    meta.appendChild(topicEl);
  }

  return meta;
}

function createClusterDisclosure(art, siblings, onOpen) {
  const primarySource = art.sourceName || art.source || '';
  const allSources = Array.from(
    new Set([
      ...(art.clusterSources || []),
      ...siblings.map((s) => s.sourceName || s.source),
    ].filter((s) => s && s !== primarySource)),
  );
  if (allSources.length === 0 && siblings.length === 0) return null;

  const wrap = document.createElement('div');
  wrap.className = 'cluster-disclosure';

  const shown = allSources.slice(0, 2);
  const extra = allSources.length - shown.length;
  const labelText = shown.length > 0
    ? `Also reported by ${shown.join(', ')}${extra > 0 ? ` +${extra}` : ''}`
    : `${siblings.length} related report${siblings.length > 1 ? 's' : ''}`;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'cluster-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.textContent = labelText;

  const list = document.createElement('div');
  list.className = 'cluster-list hidden';

  if (siblings.length > 0) {
    siblings.forEach((sib) => {
      const row = document.createElement('div');
      row.className = 'cluster-item';
      const src = document.createElement('span');
      src.textContent = sib.sourceName || sib.source || '';
      const link = document.createElement('a');
      link.href = `#/read/${encodeURIComponent(sib.id)}`;
      link.textContent = sib.title || 'Read coverage';
      link.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onOpen(sib);
      });
      row.append(src, link);
      list.appendChild(row);
    });
  } else {
    allSources.forEach((s) => {
      const row = document.createElement('div');
      row.className = 'cluster-item';
      row.textContent = s;
      list.appendChild(row);
    });
  }

  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded));
    list.classList.toggle('hidden', expanded);
  });

  wrap.append(toggle, list);
  return wrap;
}

/**
 * Groups articles by clusterId so duplicate coverage is collapsed under the lead item.
 */
export function groupByCluster(articles) {
  const seenCluster = new Map();
  const grouped = [];

  for (const art of articles) {
    if (art.clusterId && seenCluster.has(art.clusterId)) {
      seenCluster.get(art.clusterId).siblings.push(art);
    } else {
      const entry = { article: art, siblings: [] };
      if (art.clusterId) seenCluster.set(art.clusterId, entry);
      grouped.push(entry);
    }
  }
  return grouped;
}

export function renderFeedSkeleton(container, layout = 'frontpage') {
  container.textContent = '';
  if (layout === 'frontpage') {
    const top = document.createElement('div');
    top.className = 'frontpage-top';

    const lead = document.createElement('div');
    lead.className = 'lead-story';
    lead.innerHTML = `
      <div class="lead-media skeleton-block"></div>
      <div class="skeleton-line w-40"></div>
      <div class="skeleton-line h-xl w-90"></div>
      <div class="skeleton-line w-75"></div>
    `;

    const sec = document.createElement('div');
    sec.className = 'secondary-column';
    for (let i = 0; i < 3; i++) {
      const item = document.createElement('div');
      item.className = 'secondary-story';
      item.innerHTML = `
        <div class="skeleton-line w-40"></div>
        <div class="skeleton-line h-lg w-90"></div>
        <div class="skeleton-line w-75"></div>
      `;
      sec.appendChild(item);
    }
    top.append(lead, sec);
    container.appendChild(top);
  }

  const list = document.createElement('div');
  list.className = 'story-list';
  for (let i = 0; i < 6; i++) {
    const row = document.createElement('div');
    row.className = 'story-row';
    row.innerHTML = `
      <div class="story-row-content">
        <div class="skeleton-line w-40"></div>
        <div class="skeleton-line h-lg w-90"></div>
        <div class="skeleton-line w-75"></div>
      </div>
      <div class="story-thumb skeleton-block"></div>
    `;
    list.appendChild(row);
  }
  container.appendChild(list);
}

function createStoryRow({ article: art, siblings }, { readSet, showThumbnails, autoRtl, onOpen }) {
  const isVisited = readSet.has(art.id);
  const row = document.createElement('article');
  row.className = `story-row${!showThumbnails ? ' no-thumb' : ''}${isVisited ? ' story-visited' : ''}`;
  if (autoRtl) row.dir = art.lang === 'ar' ? 'rtl' : 'ltr';
  row.lang = art.lang || 'en';

  const content = document.createElement('div');
  content.className = 'story-row-content';
  content.appendChild(createMetaEl(art, isVisited));

  const title = document.createElement('h3');
  title.className = 'story-row-headline';
  title.dir = 'auto';
  title.textContent = art.title;
  content.appendChild(title);

  if (art.summary) {
    const sum = document.createElement('p');
    sum.className = 'story-row-summary';
    sum.dir = 'auto';
    sum.textContent = art.summary;
    content.appendChild(sum);
  }

  const clusterEl = createClusterDisclosure(art, siblings, onOpen);
  if (clusterEl) content.appendChild(clusterEl);

  row.appendChild(content);
  if (showThumbnails) {
    row.appendChild(createMediaBox(art, 'story-thumb'));
  }

  row.addEventListener('click', () => onOpen(art));
  return row;
}

export function renderFeed(container, items, { layout = 'frontpage', readSet, showThumbnails = true, autoRtl = true, lastVisitAt = 0, onOpen }) {
  container.textContent = '';

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No stories match your current filters.';
    container.appendChild(empty);
    return;
  }

  const grouped = groupByCluster(items);
  let dividerInserted = false;

  const maybeInsertNewSinceDivider = (parent, art, nextArt) => {
    if (dividerInserted || !lastVisitAt || !nextArt) return;
    if ((art.publishedAt || 0) > lastVisitAt && (nextArt.publishedAt || 0) <= lastVisitAt) {
      const div = document.createElement('div');
      div.className = 'new-since-divider';
      div.textContent = 'New since your last visit';
      parent.appendChild(div);
      dividerInserted = true;
    }
  };

  let listStartIdx = 0;

  if (layout === 'frontpage' && grouped.length >= 2) {
    const topSection = document.createElement('div');
    topSection.className = 'frontpage-top';

    // 1 Lead Story
    const leadEntry = grouped[0];
    const leadArt = leadEntry.article;
    const leadVisited = readSet.has(leadArt.id);
    const leadEl = document.createElement('article');
    leadEl.className = `lead-story${leadVisited ? ' story-visited' : ''}`;
    if (autoRtl) leadEl.dir = leadArt.lang === 'ar' ? 'rtl' : 'ltr';
    leadEl.lang = leadArt.lang || 'en';

    if (showThumbnails) {
      leadEl.appendChild(createMediaBox(leadArt, 'lead-media'));
    }
    leadEl.appendChild(createMetaEl(leadArt, leadVisited));

    const leadTitle = document.createElement('h2');
    leadTitle.className = 'lead-headline';
    leadTitle.dir = 'auto';
    leadTitle.textContent = leadArt.title;
    leadEl.appendChild(leadTitle);

    if (leadArt.summary) {
      const leadSum = document.createElement('p');
      leadSum.className = 'lead-summary';
      leadSum.dir = 'auto';
      leadSum.textContent = leadArt.summary;
      leadEl.appendChild(leadSum);
    }

    const leadCluster = createClusterDisclosure(leadArt, leadEntry.siblings, onOpen);
    if (leadCluster) leadEl.appendChild(leadCluster);
    leadEl.addEventListener('click', () => onOpen(leadArt));
    topSection.appendChild(leadEl);

    // 2-3 Secondary Stories
    const secCount = Math.min(3, grouped.length - 1);
    const secCol = document.createElement('div');
    secCol.className = 'secondary-column';

    for (let i = 1; i <= secCount; i++) {
      const entry = grouped[i];
      const art = entry.article;
      const visited = readSet.has(art.id);
      const secEl = document.createElement('article');
      secEl.className = `secondary-story${visited ? ' story-visited' : ''}`;
      if (autoRtl) secEl.dir = art.lang === 'ar' ? 'rtl' : 'ltr';
      secEl.lang = art.lang || 'en';

      secEl.appendChild(createMetaEl(art, visited));

      const h = document.createElement('h2');
      h.className = 'secondary-headline';
      h.dir = 'auto';
      h.textContent = art.title;
      secEl.appendChild(h);

      if (art.summary) {
        const p = document.createElement('p');
        p.className = 'secondary-summary';
        p.dir = 'auto';
        p.textContent = art.summary;
        secEl.appendChild(p);
      }

      const cl = createClusterDisclosure(art, entry.siblings, onOpen);
      if (cl) secEl.appendChild(cl);

      secEl.addEventListener('click', () => onOpen(art));
      secCol.appendChild(secEl);
    }

    topSection.appendChild(secCol);
    container.appendChild(topSection);
    listStartIdx = 1 + secCount;
  }

  // Dense List for remaining stories (or all stories in Compact list)
  if (listStartIdx < grouped.length) {
    const listWrap = document.createElement('div');
    listWrap.className = 'story-list';
    for (let i = listStartIdx; i < grouped.length; i++) {
      const entry = grouped[i];
      listWrap.appendChild(createStoryRow(entry, { readSet, showThumbnails, autoRtl, onOpen }));
      const nextEntry = grouped[i + 1];
      if (nextEntry) {
        maybeInsertNewSinceDivider(listWrap, entry.article, nextEntry.article);
      }
    }
    container.appendChild(listWrap);
  }
}

export function renderReaderPage(container, { article, extracted, isBookmarked, settings, prevArticle, nextArticle, onBack, onToggleBookmark, onFontSize, onFontPair, onTheme, onTranslate, onNavigate }) {
  container.textContent = '';

  const page = document.createElement('article');
  page.className = 'reader-page';

  // Top bar
  const topbar = document.createElement('div');
  topbar.className = 'reader-topbar';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'btn btn-sm';
  backBtn.innerHTML = `${iconHtml('arrowLeft')}<span>Back</span>`;
  backBtn.addEventListener('click', onBack);

  const controls = document.createElement('div');
  controls.className = 'reader-controls';

  // 3-step font size toggle
  const sizeSteps = ['sm', 'md', 'lg'];
  const currentStep = sizeSteps.includes(settings.fontSize) ? settings.fontSize : 'md';
  const sizeLabels = { sm: 'A-', md: 'A', lg: 'A+' };
  sizeSteps.forEach((step) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn btn-sm${currentStep === step ? ' btn-accent' : ''}`;
    b.textContent = sizeLabels[step];
    b.title = `Font size: ${step.toUpperCase()}`;
    b.addEventListener('click', () => onFontSize(step));
    controls.appendChild(b);
  });

  // Serif / Sans toggle
  const fontPairBtn = document.createElement('button');
  fontPairBtn.type = 'button';
  fontPairBtn.className = 'btn btn-sm';
  fontPairBtn.innerHTML = `${iconHtml('type')}<span>${settings.fontPair === 'sans' ? 'Sans' : 'Serif'}</span>`;
  fontPairBtn.addEventListener('click', () => onFontPair(settings.fontPair === 'sans' ? 'serif' : 'sans'));
  controls.appendChild(fontPairBtn);

  // Theme toggle
  const themeOrder = ['paper', 'dark', 'sepia'];
  const curTheme = themeOrder.includes(settings.theme) ? settings.theme : 'paper';
  const nextTheme = themeOrder[(themeOrder.indexOf(curTheme) + 1) % themeOrder.length];
  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'btn btn-sm';
  themeBtn.textContent = `Theme: ${curTheme[0].toUpperCase() + curTheme.slice(1)}`;
  themeBtn.addEventListener('click', () => onTheme(nextTheme));
  controls.appendChild(themeBtn);

  // Translate select
  const translateSel = document.createElement('select');
  translateSel.className = 'select btn-sm';
  translateSel.setAttribute('aria-label', 'Translate article');
  translateSel.innerHTML = `
    <option value="off">Translate: Off</option>
    <option value="ar">Translate: العربية</option>
    <option value="en">Translate: English</option>
    <option value="fr">Translate: Français</option>
  `;
  translateSel.addEventListener('change', (e) => onTranslate(e.target.value, bodyEl, translateSel));
  controls.appendChild(translateSel);

  // Bookmark button
  const bmBtn = document.createElement('button');
  bmBtn.type = 'button';
  bmBtn.className = `btn btn-sm${isBookmarked ? ' btn-accent' : ''}`;
  bmBtn.innerHTML = `${iconHtml(isBookmarked ? 'bookmarkFilled' : 'bookmark')}<span>${isBookmarked ? 'Saved' : 'Save'}</span>`;
  bmBtn.addEventListener('click', onToggleBookmark);
  controls.appendChild(bmBtn);

  // Open original
  const origLink = document.createElement('a');
  origLink.className = 'btn btn-sm';
  origLink.href = article.url;
  origLink.target = '_blank';
  origLink.rel = 'noopener noreferrer';
  origLink.innerHTML = `<span>Open original</span>${iconHtml('externalLink')}`;
  controls.appendChild(origLink);

  topbar.append(backBtn, controls);
  page.appendChild(topbar);

  // Header
  const header = document.createElement('header');
  header.className = 'reader-header';

  const kicker = document.createElement('div');
  kicker.className = 'reader-kicker';

  const srcSpan = document.createElement('span');
  srcSpan.className = 'story-source';
  srcSpan.textContent = extracted?.siteName || article.sourceName || article.source || 'Source';

  const dateTime = document.createElement('time');
  dateTime.className = 'meta-time';
  if (article.publishedAt) {
    dateTime.dateTime = new Date(article.publishedAt).toISOString();
    dateTime.textContent = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(article.publishedAt));
  }

  const readMins = extracted?.readTimeMins || estimateReadTime(article.summary || '');
  const readTimeEl = document.createElement('span');
  readTimeEl.className = 'read-time';
  readTimeEl.textContent = `${readMins} min read`;

  kicker.append(srcSpan, document.createTextNode('·'), dateTime, document.createTextNode('·'), readTimeEl);

  const titleEl = document.createElement('h1');
  titleEl.className = 'reader-title';
  titleEl.dir = 'auto';
  titleEl.textContent = extracted?.title || article.title;

  header.append(kicker, titleEl);
  page.appendChild(header);

  // Video embed if YouTube
  const ytUrl = article.videoId ? getYouTubeEmbedUrl(article.videoId) : '';
  if (ytUrl) {
    const iframe = document.createElement('iframe');
    iframe.className = 'reader-video-frame';
    iframe.src = ytUrl;
    iframe.allowFullscreen = true;
    page.appendChild(iframe);
  }

  // Body
  const bodyEl = document.createElement('div');
  bodyEl.className = `reader-body${settings.fontPair === 'sans' ? ' is-sans' : ''}`;
  bodyEl.dataset.fontStep = currentStep;
  bodyEl.dir = 'auto';
  if (article.lang) bodyEl.lang = article.lang;

  if (extracted?.contentHtml) {
    renderSafeHtmlToElement(extracted.contentHtml, bodyEl);
  } else if (extracted?.paragraphs?.length) {
    extracted.paragraphs.forEach((pText) => {
      const p = document.createElement('p');
      p.dir = 'auto';
      p.textContent = pText;
      bodyEl.appendChild(p);
    });
  } else {
    const p = document.createElement('p');
    p.dir = 'auto';
    p.textContent = article.summary || 'Full text could not be extracted. Use Open original above to read on the publisher site.';
    bodyEl.appendChild(p);
  }

  page.appendChild(bodyEl);

  // Footer Prev/Next Navigation
  const footerNav = document.createElement('div');
  footerNav.className = 'reader-footer-nav';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn btn-sm';
  prevBtn.disabled = !prevArticle;
  prevBtn.textContent = prevArticle ? `Previous (k): ${prevArticle.title.slice(0, 42)}...` : 'No previous article';
  if (prevArticle) prevBtn.addEventListener('click', () => onNavigate(prevArticle));

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn btn-sm';
  nextBtn.disabled = !nextArticle;
  nextBtn.textContent = nextArticle ? `Next (j): ${nextArticle.title.slice(0, 42)}...` : 'No next article';
  if (nextArticle) nextBtn.addEventListener('click', () => onNavigate(nextArticle));

  footerNav.append(prevBtn, nextBtn);
  page.appendChild(footerNav);

  container.appendChild(page);
}

export function renderTrendsView(container, { intel, googleTrends, geo, onGeoChange, onSelectTerm }) {
  container.innerHTML = `
    <div class="panel-card">
      <div class="flex-between">
        <h2 class="panel-heading">Google Trends</h2>
        <select id="gtGeoSelect" class="select" aria-label="Trends region">
          <option value="DZ" ${geo === 'DZ' ? 'selected' : ''}>Algeria</option>
          <option value="US" ${geo === 'US' ? 'selected' : ''}>United States</option>
          <option value="GB" ${geo === 'GB' ? 'selected' : ''}>United Kingdom</option>
          <option value="EG" ${geo === 'EG' ? 'selected' : ''}>Egypt</option>
          <option value="SA" ${geo === 'SA' ? 'selected' : ''}>Saudi Arabia</option>
          <option value="MA" ${geo === 'MA' ? 'selected' : ''}>Morocco</option>
        </select>
      </div>
      <div class="flex-row" style="margin-top:12px;">
        ${googleTrends.map((t) => `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer" class="filter-chip">${esc(t.title)} (${esc(t.traffic)})</a>`).join('') || '<span class="header-date">Loading trends...</span>'}
      </div>
    </div>
    <div class="panel-card">
      <h2 class="panel-heading">Trending Topics &amp; Keywords</h2>
      <div class="flex-row">
        ${[...intel.topHashtags, ...intel.topWords].map((w) => `<button type="button" class="filter-chip" data-term="${esc(w.label)}">${esc(w.label)} (${w.count})</button>`).join('')}
      </div>
    </div>
  `;
  container.querySelector('#gtGeoSelect').addEventListener('change', (e) => onGeoChange(e.target.value));
  container.querySelectorAll('[data-term]').forEach((b) => b.addEventListener('click', () => onSelectTerm(b.dataset.term)));
}

export function renderSocialHeader(container, { activePlatform, onPlatform, onQuickAdd }) {
  const plats = ['all', 'instagram', 'x', 'reddit', 'bluesky', 'mastodon', 'telegram', 'youtube'];
  container.innerHTML = `
    <div class="panel-card">
      <div class="flex-row" style="margin-bottom:12px;">
        ${plats.map((p) => `<button type="button" class="btn btn-sm ${activePlatform === p ? 'btn-primary' : ''}" data-plat="${p}">${p.toUpperCase()}</button>`).join('')}
      </div>
      <div class="flex-row">
        <select id="quickSocType" class="select">
          <option value="telegram">Telegram @channel</option>
          <option value="reddit">Subreddit (r/name)</option>
          <option value="youtube">YouTube Channel ID</option>
          <option value="rss">RSS Bridge URL</option>
        </select>
        <input id="quickSocVal" class="input" style="flex:1;min-width:180px;" placeholder="e.g. AJA_Egypt or r/webdev or RSS URL..." />
        <button id="quickSocBtn" class="btn btn-primary btn-sm" type="button">Track</button>
      </div>
    </div>
  `;
  container.querySelectorAll('[data-plat]').forEach((b) => b.addEventListener('click', () => onPlatform(b.dataset.plat)));
  container.querySelector('#quickSocBtn').addEventListener('click', () => {
    const type = container.querySelector('#quickSocType').value;
    const val = container.querySelector('#quickSocVal').value.trim();
    if (val) onQuickAdd(type, val);
  });
}

export function renderSettingsView(container, { sources, profile, onSaveProfile, onToggleSource, onTestSource, onDeleteSource, onExportOpml }) {
  container.innerHTML = `
    <div class="panel-card">
      <h2 class="panel-heading">Editorial Rules &amp; Backup</h2>
      <div class="settings-grid">
        <label class="popover-field"><span class="popover-label">Watchlist (comma-separated)</span><input id="setWatch" class="input" value="${esc((profile.watchlist || []).join(', '))}" /></label>
        <label class="popover-field"><span class="popover-label">Muted Words (comma-separated)</span><input id="setMute" class="input" value="${esc((profile.mutedWords || []).join(', '))}" /></label>
      </div>
      <div class="flex-row" style="margin-top:12px;">
        <button id="saveSetBtn" class="btn btn-primary btn-sm" type="button">Save Rules</button>
        <button id="expOpmlBtn" class="btn btn-sm" type="button">Export OPML</button>
        <button id="expJsonBtn" class="btn btn-sm" type="button">Export JSON</button>
      </div>
    </div>
    <div class="panel-card">
      <div class="flex-between" style="margin-bottom:12px;">
        <h2 class="panel-heading" style="margin:0;">Sources (${sources.length})</h2>
        <input id="sourceSearchInput" class="input" type="search" placeholder="Filter sources..." />
      </div>
      <div>
        ${sources.map((s) => `
          <div class="source-row" data-name="${esc((s.name + ' ' + s.topic).toLowerCase())}">
            <div>
              <span class="health-dot ${s.health?.status === 'error' || s.health?.status === 'degraded' || s.health?.status === 'dead' ? 'health-err' : 'health-ok'}"></span>
              <strong>${esc(s.name)}</strong> <span class="header-date">(${esc(s.topic)} · ${s.health?.latencyMs ?? '-'}ms)</span>
            </div>
            <div class="flex-row">
              <button type="button" class="btn btn-sm" data-test="${s.id}">Test</button>
              <button type="button" class="btn btn-sm" data-toggle="${s.id}">${s.enabled === false ? 'Enable' : 'Disable'}</button>
              <button type="button" class="btn btn-sm" data-del="${s.id}" aria-label="Delete source">${iconHtml('close')}</button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  const persistSettings = () => {
    profile.watchlist = container.querySelector('#setWatch').value.split(/[,،]/).map((s) => s.trim()).filter(Boolean);
    profile.mutedWords = container.querySelector('#setMute').value.split(/[,،]/).map((s) => s.trim()).filter(Boolean);
    onSaveProfile(profile);
  };
  container.querySelector('#saveSetBtn').addEventListener('click', persistSettings);
  container.querySelector('#setWatch').addEventListener('change', persistSettings);
  container.querySelector('#setMute').addEventListener('change', persistSettings);
  container.querySelector('#expOpmlBtn').addEventListener('click', onExportOpml);
  container.querySelector('#expJsonBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pulse-backup.json';
    a.click();
  });
  const searchSrc = container.querySelector('#sourceSearchInput');
  searchSrc.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    container.querySelectorAll('.source-row').forEach((row) => {
      row.classList.toggle('hidden', q && !row.dataset.name.includes(q));
    });
  });
  container.querySelectorAll('[data-test]').forEach((b) => b.addEventListener('click', () => onTestSource(b.dataset.test, b)));
  container.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => onToggleSource(b.dataset.toggle)));
  container.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => onDeleteSource(b.dataset.del)));
}
