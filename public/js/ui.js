/**
 * js/ui.js — Modular UI Renderers for Pulse V4
 */

import { TOPICS } from './feeds.js';

export function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function relTime(ts) {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  return hr < 24 ? `${hr}h` : `${Math.floor(hr / 24)}d`;
}

export function createCard(art, { clusterSize, isWatchlist, showThumbnails, autoRtl, onOpen }) {
  const card = document.createElement('article');
  card.className = `article-card${isWatchlist ? ' watchlist-hit' : ''}`;
  if (autoRtl) card.dir = art.lang === 'ar' ? 'rtl' : 'ltr';
  card.lang = art.lang || 'en';

  if (showThumbnails && art.image) {
    const media = document.createElement('div');
    media.className = 'card-media';
    const img = document.createElement('img');
    img.src = art.image;
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => {
      const tile = document.createElement('div');
      tile.className = 'card-fallback-tile';
      tile.style.background = `hsl(${((art.topic || 'news').length * 37) % 360}, 45%, 35%)`;
      tile.textContent = (art.sourceName || art.source || '?')[0].toUpperCase();
      media.innerHTML = '';
      media.appendChild(tile);
    };
    media.appendChild(img);
    card.appendChild(media);
  } else if (showThumbnails) {
    const media = document.createElement('div');
    media.className = 'card-media';
    const tile = document.createElement('div');
    tile.className = 'card-fallback-tile';
    tile.style.background = `hsl(${((art.topic || 'news').length * 37) % 360}, 45%, 35%)`;
    tile.textContent = (art.sourceName || art.source || '?')[0].toUpperCase();
    media.appendChild(tile);
    card.appendChild(media);
  }

  const body = document.createElement('div');
  body.className = 'card-body';
  const badge = art.platform && art.platform !== 'news' ? art.platform.toUpperCase() : art.topic;
  const sourceLabel = art.sourceName || art.source || 'Unknown';
  body.innerHTML = `
    <div class="card-meta">
      <strong>${esc(sourceLabel)}</strong>
      <span>${esc(badge)} · ${relTime(art.publishedAt)}${art.dateEstimated || art.dateApprox ? ' ~' : ''}</span>
    </div>
    <h2 class="card-title" dir="auto">${esc(art.title)}</h2>
    <p class="card-summary" dir="auto">${esc(art.summary)}</p>
    <div class="card-footer">
      <span>${clusterSize > 1 ? `🌐 Covered by ${clusterSize} sources` : ''}${art._isImportant ? ' ⭐ Important' : ''}</span>
      <span>${art.engagement ? `🔥 ${art.engagement} ` : ''}${art._rankBreakdown ? `<span class="cursor-help" title="BM25F: ${art._rankBreakdown.bm25f} | Authority P: ${art._rankBreakdown.authorityP} | Age: ${art._rankBreakdown.ageHours}h | Diversity: ${art._rankBreakdown.diversityAdj} = ${art._rankBreakdown.finalScore}">ⓘ</span>` : ''}</span>
    </div>
  `;
  card.addEventListener('click', () => onOpen(art));
  card.appendChild(body);
  return card;
}

export function renderTrendsView(container, { intel, googleTrends, geo, onGeoChange, onSelectTerm }) {
  container.innerHTML = `
    <div class="panel-card">
      <div class="flex-between mb-sm">
        <strong>📈 Google Trends Live Board</strong>
        <select id="gtGeoSelect" class="select">
          <option value="DZ" ${geo === 'DZ' ? 'selected' : ''}>🇩🇿 Algeria</option>
          <option value="US" ${geo === 'US' ? 'selected' : ''}>🇺🇸 US</option>
          <option value="GB" ${geo === 'GB' ? 'selected' : ''}>🇬🇧 UK</option>
          <option value="EG" ${geo === 'EG' ? 'selected' : ''}>🇪🇬 Egypt</option>
          <option value="SA" ${geo === 'SA' ? 'selected' : ''}>🇸🇦 Saudi</option>
          <option value="MA" ${geo === 'MA' ? 'selected' : ''}>🇲🇦 Morocco</option>
        </select>
      </div>
      <div class="flex-row-md">
        ${googleTrends.map((t) => `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer" class="trend-pill no-underline">🔥 ${esc(t.title)} (${esc(t.traffic)})</a>`).join('') || 'Loading Google Trends...'}
      </div>
    </div>
    <div class="panel-card">
      <strong>#️⃣ Live Trending Hashtags & Words</strong>
      <div class="flex-row-md mt-sm">
        ${[...intel.topHashtags, ...intel.topWords].map((w) => `<button class="trend-pill" data-term="${esc(w.label)}">${esc(w.label)} (${w.count})</button>`).join('')}
      </div>
    </div>
  `;
  container.querySelector('#gtGeoSelect').addEventListener('change', (e) => onGeoChange(e.target.value));
  container.querySelectorAll('[data-term]').forEach((b) => b.addEventListener('click', () => onSelectTerm(b.dataset.term)));
}

export function renderSocialHeader(container, { activePlatform, onPlatform, onQuickAdd }) {
  const plats = ['all', 'instagram', 'x', 'reddit', 'bluesky', 'mastodon', 'telegram', 'youtube'];
  container.innerHTML = `
    <div class="panel-card flex-col-md">
      <div class="flex-row-sm">
        ${plats.map((p) => `<button class="btn btn-sm ${activePlatform === p ? 'btn-primary' : ''}" data-plat="${p}">${p.toUpperCase()}</button>`).join('')}
      </div>
      <div class="flex-row-md">
        <select id="quickSocType" class="select">
          <option value="telegram">Telegram @channel</option>
          <option value="reddit">Subreddit (r/name)</option>
          <option value="youtube">YouTube Channel ID</option>
          <option value="rss">Instagram / X RSS Bridge URL</option>
        </select>
        <input id="quickSocVal" class="input flex-1" placeholder="e.g. AJA_Egypt or r/webdev or RSS URL..." />
        <button id="quickSocBtn" class="btn btn-primary btn-sm" type="button">+ Track</button>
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

export function renderSettingsView(container, { sources, profile, onSaveProfile, onAddSource, onToggleSource, onTestSource, onDeleteSource, onExportOpml }) {
  container.innerHTML = `
    <div class="panel-card">
      <h3 class="mt-0">⚙️ Control Center</h3>
      <div class="settings-grid">
        <label>Watchlist (comma-separated)<input id="setWatch" class="input w-full" value="${esc((profile.watchlist || []).join(', '))}" /></label>
        <label>Muted Words (comma-separated)<input id="setMute" class="input w-full" value="${esc((profile.mutedWords || []).join(', '))}" /></label>
      </div>
      <div class="mt-sm flex-row-md">
        <button id="saveSetBtn" class="btn btn-primary btn-sm">Save Intelligence Rules</button>
        <button id="expOpmlBtn" class="btn btn-sm">Export OPML</button>
        <button id="impOpmlBtn" class="btn btn-sm">Import OPML</button>
        <input id="impOpmlFile" type="file" accept=".opml,.xml" class="hidden" />
        <button id="expJsonBtn" class="btn btn-sm">Export JSON Backup</button>
      </div>
    </div>
    <div class="panel-card">
      <div class="flex-between mb-sm">
        <h3 class="m-0">📡 Sources & Health Diagnostics (${sources.length})</h3>
        <input id="sourceSearchInput" class="input source-filter-input" type="search" placeholder="Filter sources..." />
      </div>
      <div id="sourcesListContainer" class="sources-list-scroll">
        ${sources.map((s) => `
          <div class="source-row" data-name="${esc((s.name + ' ' + s.topic).toLowerCase())}">
            <div>
              <span class="health-dot ${s.health?.status === 'error' || s.health?.status === 'degraded' || s.health?.status === 'dead' ? 'health-err' : 'health-ok'}"></span>
              <strong>${esc(s.name)}</strong> <span class="text-muted">(${esc(s.topic)} · ${s.health?.latencyMs ?? '-'}ms)</span>
            </div>
            <div class="flex-row-sm">
              <button class="btn btn-sm" data-test="${s.id}">Test</button>
              <button class="btn btn-sm" data-toggle="${s.id}">${s.enabled === false ? 'Enable' : 'Disable'}</button>
              <button class="btn btn-sm" data-del="${s.id}">✕</button>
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
    a.download = 'pulse-v4-backup.json';
    a.click();
  });
  container.querySelectorAll('[data-test]').forEach((b) => b.addEventListener('click', () => onTestSource(b.dataset.test, b)));
  container.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => onToggleSource(b.dataset.toggle)));
  container.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => onDeleteSource(b.dataset.del)));
}

export function renderAnalytics(container, articles) {
  const counts = {};
  articles.forEach((a) => { counts[a.topic] = (counts[a.topic] || 0) + 1; });
  const max = Math.max(1, ...Object.values(counts));
  container.innerHTML = '';
  TOPICS.forEach((t) => {
    const c = counts[t.id] || 0;
    const row = document.createElement('div');
    row.className = 'bar-chart-row';
    const label = document.createElement('span');
    label.className = 'bar-label';
    label.textContent = t.label;
    const track = document.createElement('div');
    track.className = 'bar-track';
    const fill = document.createElement('div');
    fill.className = 'bar-fill';
    fill.style.width = `${(c / max) * 100}%`;
    fill.style.background = t.color;
    track.appendChild(fill);
    const countEl = document.createElement('span');
    countEl.textContent = String(c);
    row.append(label, track, countEl);
    container.appendChild(row);
  });
}
