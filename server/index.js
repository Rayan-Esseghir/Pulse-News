/**
 * server.js — Portfolio-Grade Zero-Dependency Node.js Engine for Pulse V4
 * Built-in modules only: node:http, node:fs, node:path, node:url + native fetch()
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SOURCES } from '../public/js/feeds.js';
import { computeNoise } from '../public/js/noiseFilter.js';
import {
  cleanText,
  decodeHtmlEntities,
  canonicalizeUrl,
  makeArticleId,
  normalizeTitleForDedupe,
  sanitizeImageUrl,
} from './parser.js';
import { TTLCache } from './cache.js';
import {
  readJsonSafe,
  enqueueWrite,
  flushAllWrites,
  mergeDefaultSources,
  pruneOldArticles,
} from './storage.js';
import { fetchSourceWithHealth, discoverFeed, sanitizeCachedArticles } from './ingest.js';
import { clusterArticlesServer, detectBreaking, extractTrendsSnapshot } from './intelligence.js';
import { extractArticleContent } from './extractor.js';
import { safeFetch } from './lib/ssrf.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const DB_PATHS = {
  sources: path.join(DATA_DIR, 'sources.json'),
  articles: path.join(DATA_DIR, 'articles-cache.json'),
  trends: path.join(DATA_DIR, 'trends-history.json'),
  profile: path.join(DATA_DIR, 'user-profile.json'),
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ar,en-US;q=0.9,fr;q=0.8',
};

const TEN_MINS = 10 * 60 * 1000;
const proxyCache = new TTLCache({ max: 200, ttlMs: TEN_MINS });
const ogCache = new TTLCache({ max: 500, ttlMs: TEN_MINS });
const readCache = new TTLCache({ max: 200, ttlMs: TEN_MINS });
const socialCache = new TTLCache({ max: 10, ttlMs: TEN_MINS });
const trendsCache = new TTLCache({ max: 20, ttlMs: TEN_MINS });
const contextCache = new TTLCache({ max: 5, ttlMs: TEN_MINS });
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
let refreshState = { running: false, total: 0, completed: 0, lastRun: null };

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATHS.sources)) {
    atomicWrite(DB_PATHS.sources, DEFAULT_SOURCES);
  } else {
    const existing = readJsonSafe(DB_PATHS.sources, []);
    const { sources: merged, changed } = mergeDefaultSources(existing, DEFAULT_SOURCES);
    if (changed) atomicWrite(DB_PATHS.sources, merged);
  }
  if (!fs.existsSync(DB_PATHS.articles)) atomicWrite(DB_PATHS.articles, []);
  if (!fs.existsSync(DB_PATHS.trends)) atomicWrite(DB_PATHS.trends, []);
  if (!fs.existsSync(DB_PATHS.profile)) {
    atomicWrite(DB_PATHS.profile, {
      bookmarks: [],
      readHistory: [],
      mutedWords: [],
      mutedSources: [],
      watchlist: ['Algeria', 'AI', 'GPT', 'Cybersecurity', 'Champions League'],
      savedViews: [],
      settings: {
        theme: 'obsidian',
        accent: '#3b82f6',
        layout: 'grid',
        fontPair: 'sans',
        fontSize: 15,
        density: 'cozy',
        showThumbnails: true,
        autoRtl: true,
        translateTarget: 'off',
        autoRefreshMins: 15,
      },
    });
  }
}

function atomicWrite(filePath, data) {
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (aborted) return;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', (err) => {
      if (!aborted) reject(Object.assign(err, { status: 400 }));
    });
  });
}

function validateStatePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Body must be a JSON object';
  const arrayFields = ['bookmarks', 'readHistory', 'mutedWords', 'mutedSources', 'watchlist', 'savedViews', 'customRules'];
  for (const field of arrayFields) {
    if (body[field] !== undefined && !Array.isArray(body[field])) {
      return `Field "${field}" must be an array`;
    }
  }
  if (body.settings !== undefined && (!body.settings || typeof body.settings !== 'object' || Array.isArray(body.settings))) {
    return 'Field "settings" must be an object';
  }
  return null;
}

function extractMeta(html, attr, val) {
  const r1 = new RegExp(`<meta[^>]+${attr}=["']${val}["'][^>]+content=["']([^"']+)["']`, 'i');
  const r2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${val}["']`, 'i');
  const m = html.match(r1) || html.match(r2);
  return m ? decodeHtmlEntities(m[1]) : null;
}

function dedupeArticles(list) {
  const byUrl = new Map();
  const byTitle = new Map();
  const pickBetter = (a, b) => {
    const scoreA = (a.image ? 1000 : 0) + (a.summary?.length || 0);
    const scoreB = (b.image ? 1000 : 0) + (b.summary?.length || 0);
    const best = scoreA >= scoreB ? { ...a } : { ...b };
    const other = scoreA >= scoreB ? b : a;
    const mergedSources = Array.from(new Set([...(best.sources || [best.sourceName || best.source]), ...(other.sources || [other.sourceName || other.source])].filter(Boolean)));
    best.sources = mergedSources;
    return best;
  };

  for (const raw of list) {
    if (!raw?.url) continue;
    const canon = canonicalizeUrl(raw.url);
    if (!canon) continue;
    const item = { ...raw, url: canon, id: makeArticleId(canon) };
    if (byUrl.has(canon)) {
      const merged = pickBetter(byUrl.get(canon), item);
      byUrl.set(canon, merged);
      continue;
    }
    const normTitle = normalizeTitleForDedupe(item.title || '', item.lang || 'en');
    if (normTitle && byTitle.has(normTitle)) {
      const existingUrl = byTitle.get(normTitle);
      const merged = pickBetter(byUrl.get(existingUrl), item);
      byUrl.set(existingUrl, merged);
      continue;
    }
    byUrl.set(canon, item);
    if (normTitle) byTitle.set(normTitle, canon);
  }
  return Array.from(byUrl.values());
}

async function runBackgroundRefresh() {
  if (refreshState.running) return;
  const allSources = readJsonSafe(DB_PATHS.sources, DEFAULT_SOURCES);
  const sources = allSources.filter((s) => s.enabled !== false);
  refreshState = { running: true, total: sources.length, completed: 0, lastRun: Date.now() };

  const allArticles = [];
  const CONCURRENCY = 6;
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < sources.length) {
      const src = sources[nextIdx++];
      const r = await fetchSourceWithHealth(src, BROWSER_HEADERS);
      allArticles.push(...r.items);
      refreshState.completed += 1;
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, sources.length) }, () => worker()));

  enqueueWrite(DB_PATHS.sources, allSources, { backupDir: BACKUP_DIR });
  const profile = readJsonSafe(DB_PATHS.profile, {});
  const bookmarkedIds = new Set((profile.bookmarks || []).map((b) => (typeof b === 'string' ? b : b?.id)).filter(Boolean));
  const maxDays = profile.settings?.autoPruneDays || 14;
  const existing = readJsonSafe(DB_PATHS.articles, []);
  let merged = pruneOldArticles(dedupeArticles([...allArticles, ...existing]), maxDays, bookmarkedIds)
    .sort((a, b) => {
      const estA = Boolean(a.dateEstimated || a.dateApprox);
      const estB = Boolean(b.dateEstimated || b.dateApprox);
      if (estA !== estB) return estA ? 1 : -1;
      return (b.publishedAt || 0) - (a.publishedAt || 0);
    })
    .slice(0, 3000);
  merged = clusterArticlesServer(merged);
  merged = detectBreaking(merged, profile.watchlist || []);
  for (const art of merged) {
    const { noiseScore, noiseReason } = computeNoise(art);
    art.noiseScore = noiseScore;
    art.noiseReason = noiseReason;
  }
  await enqueueWrite(DB_PATHS.articles, merged, { backupDir: BACKUP_DIR });

  // Persist hourly trends snapshot in trends-history.json
  const trendsHistory = readJsonSafe(DB_PATHS.trends, []);
  const lastSnap = trendsHistory[trendsHistory.length - 1];
  if (!lastSnap || Date.now() - lastSnap.ts >= 55 * 60_000) {
    trendsHistory.push(extractTrendsSnapshot(merged));
    await enqueueWrite(DB_PATHS.trends, trendsHistory.slice(-168));
  }
  refreshState.running = false;
}

async function handleGoogleTrends(geo, res) {
  try {
    const url = `https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo || 'DZ')}`;
    const r = await fetch(url, { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(8000) });
    const xml = await r.text();
    const blocks = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
    const trends = blocks.slice(0, 15).map((b) => ({
      title: cleanText((b.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || ''),
      traffic: cleanText((b.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/i) || [])[1] || '1K+'),
      image: cleanText((b.match(/<ht:picture>([\s\S]*?)<\/ht:picture>/i) || [])[1] || '') || null,
      url: cleanText((b.match(/<ht:news_item_url>([\s\S]*?)<\/ht:news_item_url>/i) || [])[1] || '') || '#',
      newsTitle: cleanText((b.match(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/i) || [])[1] || ''),
    }));
    return sendJson(res, 200, { geo, trends });
  } catch (err) {
    return sendJson(res, 200, { geo, trends: [], error: err.message });
  }
}

async function handleSocialAggregate(res) {
  const posts = [];
  const tasks = [
    // 1. Mastodon Public Trends
    fetch('https://mastodon.social/api/v1/trends/statuses?limit=10', { signal: AbortSignal.timeout(6000) })
      .then((r) => r.json())
      .then((arr) => {
        if (Array.isArray(arr)) {
          arr.forEach((s) => posts.push({
            id: `masto-${s.id}`,
            title: cleanText(s.content).slice(0, 120),
            summary: cleanText(s.content),
            url: s.url,
            image: s.media_attachments?.[0]?.preview_url || null,
            avatar: s.account?.avatar || null,
            handle: `@${s.account?.acct || 'mastodon'}`,
            source: s.account?.display_name || 'Mastodon',
            platform: 'mastodon',
            topic: 'social',
            region: 'GLOBAL',
            lang: s.language || 'en',
            engagement: (s.favourites_count || 0) + (s.reblogs_count || 0) * 2,
            publishedAt: Date.parse(s.created_at) || Date.now(),
          }));
        }
      }).catch(() => {}),

    // 2. Bluesky Trending Topics
    fetch('https://public.api.bsky.app/xrpc/app.bsky.unspecced.getTrendingTopics?limit=12', { signal: AbortSignal.timeout(6000) })
      .then((r) => r.json())
      .then((data) => {
        (data?.topics || []).forEach((t, i) => posts.push({
          id: `bsky-trend-${i}`,
          title: `Bluesky Trend: ${t.topic}`,
          summary: t.description || `Trending topic on Bluesky: ${t.topic}`,
          url: `https://bsky.app/search?q=${encodeURIComponent(t.topic)}`,
          source: 'Bluesky Trends',
          handle: '@bsky.app',
          platform: 'bluesky',
          topic: 'social',
          region: 'GLOBAL',
          lang: 'en',
          engagement: 100 - i * 5,
          publishedAt: Date.now() - i * 60000,
        }));
      }).catch(() => {}),

    // 3. Reddit Hot (with Google News fallback)
    ...['algeria', 'worldnews', 'technology', 'ArtificialInteligence'].map((sub) =>
      fetch(`https://www.reddit.com/r/${sub}/hot.json?limit=6`, {
        headers: { 'User-Agent': 'PulseNewsHub/4.0 (Portfolio Project)' },
        signal: AbortSignal.timeout(6000),
      })
        .then((r) => { if (!r.ok) throw new Error('Reddit blocked'); return r.json(); })
        .then((d) => {
          (d?.data?.children || []).forEach(({ data: p }) => posts.push({
            id: `reddit-${p.id}`,
            title: p.title,
            summary: (p.selftext || '').slice(0, 220) || `r/${sub} · ${p.ups} upvotes · ${p.num_comments} comments`,
            url: `https://www.reddit.com${p.permalink}`,
            image: p.thumbnail?.startsWith('http') ? p.thumbnail : null,
            source: `r/${sub}`,
            handle: `u/${p.author}`,
            platform: 'reddit',
            topic: sub === 'algeria' ? 'algeria' : 'social',
            region: sub === 'algeria' ? 'DZ' : 'GLOBAL',
            lang: 'en',
            engagement: (p.ups || 0) + (p.num_comments || 0),
            publishedAt: (p.created_utc || 0) * 1000 || Date.now(),
          }));
        })
        .catch(() => {})
    ),

    // 4. Hacker News Top
    fetch('https://hacker-news.firebaseio.com/v0/topstories.json', { signal: AbortSignal.timeout(6000) })
      .then((r) => r.json())
      .then((ids) => Promise.all((ids || []).slice(0, 8).map((id) =>
        fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then((r) => r.json())
      )))
      .then((items) => items.forEach((it) => {
        if (it?.title) posts.push({
          id: `hn-${it.id}`,
          title: it.title,
          summary: `Hacker News · ${it.score || 0} pts · ${it.descendants || 0} comments`,
          url: it.url || `https://news.ycombinator.com/item?id=${it.id}`,
          source: 'Hacker News',
          platform: 'dev',
          topic: 'dev',
          region: 'GLOBAL',
          lang: 'en',
          engagement: it.score || 0,
          publishedAt: (it.time || 0) * 1000 || Date.now(),
        });
      })).catch(() => {}),
  ];

  await Promise.allSettled(tasks);
  return sendJson(res, 200, { posts: posts.sort((a, b) => b.publishedAt - a.publishedAt) });
}

async function handleTelegram(channel, res) {
  try {
    const r = await fetch(`https://t.me/s/${encodeURIComponent(channel)}`, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(8000),
    });
    const html = await r.text();
    const blocks = html.match(/<div class="tgme_widget_message_wrap[\s\S]*?(?=<div class="tgme_widget_message_wrap|$)/gi) || [];
    const posts = blocks.slice(-10).map((b, i) => {
      const text = cleanText((b.match(/<div class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || '');
      if (!text) return null;
      const url = (b.match(/class="tgme_widget_message_date"[^>]+href="([^"]+)"/i) || [])[1] || `https://t.me/s/${channel}`;
      const img = (b.match(/tgme_widget_message_photo_wrap[^>]+style="[^"]*url\('([^']+)'\)/i) || [])[1] || null;
      return {
        id: `tg-${channel}-${i}`,
        title: text.slice(0, 120),
        summary: text,
        url,
        image: img,
        source: `@${channel}`,
        platform: 'telegram',
        topic: 'social',
        region: 'GLOBAL',
        lang: /[\u0600-\u06FF]/.test(text) ? 'ar' : 'en',
        publishedAt: Date.now() - i * 60000,
      };
    }).filter(Boolean);
    return sendJson(res, 200, { channel, posts });
  } catch (err) {
    return sendJson(res, 200, { channel, posts: [], error: err.message });
  }
}

async function handleRead(target, res) {
  if (!target) return sendJson(res, 400, { error: 'Missing url' });
  if (readCache.has(target)) return sendJson(res, 200, readCache.get(target));
  try {
    const { finalUrl, buffer } = await safeFetch(target, { headers: BROWSER_HEADERS, timeoutMs: 8000, maxBytes: 2 * 1024 * 1024, maxRedirects: 3 });
    const html = buffer.toString('utf8');
    const title = extractMeta(html, 'property', 'og:title') || cleanText((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const image = extractMeta(html, 'property', 'og:image') || extractMeta(html, 'name', 'twitter:image');
    const siteName = extractMeta(html, 'property', 'og:site_name') || new URL(finalUrl || target).hostname;
    const extracted = extractArticleContent(html, finalUrl || target);
    const data = {
      title,
      image,
      siteName,
      contentHtml: extracted.contentHtml,
      paragraphs: extracted.paragraphs,
      wordCount: extracted.wordCount,
      readTimeMins: extracted.readTimeMins,
    };
    readCache.set(target, data);
    return sendJson(res, 200, data);
  } catch (err) {
    const status = err.message?.includes('Blocked') || err.message?.includes('Only http') ? 403 : 502;
    return sendJson(res, status, { error: err.message });
  }
}

async function handleTranslate(text, tl, res) {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(tl || 'ar')}&dt=t&q=${encodeURIComponent(text || '')}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const data = await r.json();
    const translated = Array.isArray(data?.[0]) ? data[0].map((s) => s[0]).join('') : text;
    return sendJson(res, 200, { translated });
  } catch {
    return sendJson(res, 200, { translated: text });
  }
}

function handleStatic(reqUrl, res) {
  let reqPath;
  try {
    reqPath = decodeURIComponent(reqUrl.pathname);
  } catch {
    res.writeHead(400);
    return res.end('Bad Request');
  }
  if (reqPath === '/') reqPath = '/index.html';
  // Block .. traversal, dotfiles (e.g. /.env, /.git), /server/*, and /data/*
  const segments = reqPath.split(/[\\/]/);
  if (
    reqPath === '/server' ||
    reqPath.startsWith('/server/') ||
    reqPath === '/data' ||
    reqPath.startsWith('/data/') ||
    segments.some((seg) => seg === '..' || seg.startsWith('.'))
  ) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  const fullPath = path.resolve(PUBLIC_DIR, `.${reqPath}`);
  if (!fullPath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(fullPath, (err, content) => {
    if (err) { res.writeHead(404); return res.end('Not Found'); }
    res.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(fullPath)] || 'application/octet-stream' });
    return res.end(content);
  });
}

function migrateIdsAndBookmarks() {
  const articles = readJson(DB_PATHS.articles, []);
  const idMap = new Map();
  let articlesChanged = false;
  const migratedArticles = [];
  for (const a of articles) {
    if (!a?.url || a.url === '#') {
      articlesChanged = true;
      continue;
    }
    const canon = canonicalizeUrl(a.url);
    if (!canon) {
      articlesChanged = true;
      continue;
    }
    const newId = makeArticleId(canon);
    if (a.id !== newId || a.url !== canon) {
      idMap.set(a.id, newId);
      articlesChanged = true;
    }
    migratedArticles.push({ ...a, id: newId, url: canon });
  }
  const { articles: sanitizedArticles, changed: textChanged } = sanitizeCachedArticles(migratedArticles);
  if (articlesChanged || textChanged) {
    atomicWrite(DB_PATHS.articles, dedupeArticles(sanitizedArticles));
  }

  const profile = readJson(DB_PATHS.profile, null);
  if (profile && Array.isArray(profile.bookmarks)) {
    let bmChanged = false;
    const newBookmarks = [];
    const seenBm = new Set();
    for (const bm of profile.bookmarks) {
      let nextId = typeof bm === 'string' ? bm : bm?.id;
      if (idMap.has(nextId)) {
        nextId = idMap.get(nextId);
        bmChanged = true;
      } else if (bm?.url) {
        const canon = canonicalizeUrl(bm.url);
        if (canon) {
          nextId = makeArticleId(canon);
          bmChanged = true;
        }
      }
      if (nextId && !seenBm.has(nextId)) {
        seenBm.add(nextId);
        newBookmarks.push(typeof bm === 'string' ? nextId : { ...bm, id: nextId });
      }
    }
    if (bmChanged) {
      profile.bookmarks = newBookmarks;
      atomicWrite(DB_PATHS.profile, profile);
    }
  }
}

ensureDataDir();
migrateIdsAndBookmarks();

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 204, {});
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (reqUrl.pathname === '/health' || reqUrl.pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, uptime: process.uptime(), refreshState });
  }

  if (reqUrl.pathname === '/api/sources') {
    if (req.method === 'GET') return sendJson(res, 200, readJson(DB_PATHS.sources, DEFAULT_SOURCES));
    if (req.method === 'POST') {
      const body = await readBody(req);
      const list = readJson(DB_PATHS.sources, DEFAULT_SOURCES);
      const entry = { id: `custom-${Date.now()}`, enabled: true, ...body };
      atomicWrite(DB_PATHS.sources, [entry, ...list]);
      return sendJson(res, 201, entry);
    }
    if (req.method === 'PUT') {
      const body = await readBody(req);
      const list = readJson(DB_PATHS.sources, DEFAULT_SOURCES).map((s) => (s.id === body.id ? { ...s, ...body } : s));
      atomicWrite(DB_PATHS.sources, list);
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === 'DELETE') {
      const id = reqUrl.searchParams.get('id');
      const list = readJson(DB_PATHS.sources, DEFAULT_SOURCES).filter((s) => s.id !== id);
      atomicWrite(DB_PATHS.sources, list);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (reqUrl.pathname === '/api/sources/test') {
    const id = reqUrl.searchParams.get('id');
    const src = readJsonSafe(DB_PATHS.sources, DEFAULT_SOURCES).find((s) => s.id === id);
    if (!src) return sendJson(res, 404, { error: 'Source not found' });
    const result = await fetchSourceWithHealth(src, BROWSER_HEADERS);
    return sendJson(res, 200, result.health);
  }

  if (reqUrl.pathname === '/api/sources/discover' && req.method === 'POST') {
    const body = await readBody(req);
    if (!body?.url) return sendJson(res, 400, { error: 'Missing url' });
    try {
      const result = await discoverFeed(body.url, BROWSER_HEADERS);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (reqUrl.pathname === '/api/context') {
    const cachedCtx = contextCache.get('algiers');
    if (cachedCtx) return sendJson(res, 200, cachedCtx);
    try {
      const [weatherRes, fxRes] = await Promise.allSettled([
        fetch('https://api.open-meteo.com/v1/forecast?latitude=36.7538&longitude=3.0588&current_weather=true', { signal: AbortSignal.timeout(6000) }).then((r) => r.json()),
        fetch('https://open.er-api.com/v6/latest/EUR', { signal: AbortSignal.timeout(6000) }).then((r) => r.json()),
      ]);
      const tempC = weatherRes.status === 'fulfilled' ? weatherRes.value?.current_weather?.temperature : null;
      const eurDzd = fxRes.status === 'fulfilled' ? fxRes.value?.rates?.DZD : null;
      const eurUsd = fxRes.status === 'fulfilled' ? fxRes.value?.rates?.USD : null;
      const usdDzd = eurDzd && eurUsd ? +(eurDzd / eurUsd).toFixed(2) : null;
      const payload = { tempC, eurDzd: eurDzd ? +eurDzd.toFixed(2) : null, usdDzd, updatedAt: Date.now() };
      contextCache.set('algiers', payload);
      return sendJson(res, 200, payload);
    } catch {
      return sendJson(res, 200, { tempC: null, eurDzd: null, usdDzd: null });
    }
  }

  if (reqUrl.pathname === '/api/articles') {
    let list = readJsonSafe(DB_PATHS.articles, []);
    if (list.length === 0 && !refreshState.running) runBackgroundRefresh();
    const sp = reqUrl.searchParams;
    const q = (sp.get('q') || '').trim().toLowerCase();
    const topic = sp.get('topic');
    const region = sp.get('region');
    const lang = sp.get('lang');
    const source = sp.get('source');
    const since = Number(sp.get('since') || 0);
    const until = Number(sp.get('until') || 0);
    const hasImage = sp.get('hasImage') === '1';
    const sort = sp.get('sort') || 'newest';
    const limit = Math.min(300, Math.max(1, Number(sp.get('limit') || 60)));
    const cursor = Math.max(0, Number(sp.get('cursor') ?? sp.get('offset') ?? 0) || 0);

    if (q || (topic && topic !== 'all') || (region && region !== 'all') || (lang && lang !== 'all') || source || since || until || hasImage) {
      list = list.filter((a) => {
        if (topic && topic !== 'all' && a.topic !== topic) return false;
        if (region && region !== 'all' && a.region !== region) return false;
        if (lang && lang !== 'all' && a.lang !== lang) return false;
        if (source && a.sourceId !== source && a.sourceName !== source) return false;
        if (since && (a.publishedAt || 0) < since) return false;
        if (until && (a.publishedAt || 0) > until) return false;
        if (hasImage && !a.image) return false;
        if (q && !(`${a.title} ${a.summary || ''} ${a.sourceName || ''}`).toLowerCase().includes(q)) return false;
        return true;
      });
    }
    if (sort === 'newest') {
      list = [...list].sort((a, b) => {
        const estA = Boolean(a.dateEstimated || a.dateApprox);
        const estB = Boolean(b.dateEstimated || b.dateApprox);
        if (estA !== estB) return estA ? 1 : -1;
        return (b.publishedAt || 0) - (a.publishedAt || 0);
      });
    }
    const total = list.length;
    const sliced = list.slice(cursor, cursor + limit).map((a) => ({
      id: a.id,
      title: a.title,
      summary: a.summary ?? null,
      url: a.url,
      image: a.image || '',
      ...(a.videoId ? { videoId: a.videoId } : {}),
      ...(a.isShort ? { isShort: true } : {}),
      sourceId: a.sourceId,
      sourceName: a.sourceName || a.source,
      sources: a.sources,
      topic: a.topic,
      lang: a.lang,
      region: a.region,
      type: a.type,
      platform: a.platform,
      publishedAt: a.publishedAt,
      ...(a.dateEstimated || a.dateApprox ? { dateEstimated: true } : {}),
      engagement: a.engagement || 0,
      ...(a.clusterId ? { clusterId: a.clusterId } : {}),
      ...(a.clusterSize ? { clusterSize: a.clusterSize } : {}),
      ...(a.isBreaking ? { isBreaking: true } : {}),
      noiseScore: a.noiseScore || 0,
      ...(a.noiseReason ? { noiseReason: a.noiseReason } : {}),
    }));
    const nextCursor = cursor + sliced.length < total ? cursor + sliced.length : null;
    const payload = JSON.stringify({ articles: sliced, total, nextCursor, hasMore: nextCursor !== null, refreshState });
    const etag = `W/"${crypto.createHash('sha1').update(payload).digest('hex').slice(0, 16)}"`;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag });
      return res.end();
    }
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (acceptEnc.includes('gzip')) {
      const gz = zlib.gzipSync(payload);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Encoding': 'gzip',
        ETag: etag,
        Vary: 'Accept-Encoding',
      });
      return res.end(gz);
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      ETag: etag,
    });
    return res.end(payload);
  }

  if (reqUrl.pathname === '/api/refresh') {
    runBackgroundRefresh();
    return sendJson(res, 202, { started: true, refreshState });
  }

  if (reqUrl.pathname === '/api/refresh-status') return sendJson(res, 200, refreshState);

  if (reqUrl.pathname === '/api/state') {
    if (req.method === 'GET') return sendJson(res, 200, readJsonSafe(DB_PATHS.profile, {}));
    if (req.method === 'POST') {
      let body;
      try {
        body = await readBody(req, 1024 * 1024);
      } catch (err) {
        return sendJson(res, err.status || 400, { ok: false, error: err.message });
      }
      const shapeErr = validateStatePayload(body);
      if (shapeErr) return sendJson(res, 400, { ok: false, error: shapeErr });
      const existing = readJsonSafe(DB_PATHS.profile, {});
      const merged = {
        ...existing,
        ...body,
        settings: { ...(existing.settings || {}), ...(body.settings || {}) },
        updatedAt: Date.now(),
      };
      await enqueueWrite(DB_PATHS.profile, merged, { backupDir: BACKUP_DIR });
      return sendJson(res, 200, { ok: true, state: merged });
    }
  }

  if (reqUrl.pathname === '/api/trends/google') return handleGoogleTrends(reqUrl.searchParams.get('geo') || 'DZ', res);
  if (reqUrl.pathname === '/api/social') return handleSocialAggregate(res);
  if (reqUrl.pathname === '/api/telegram') return handleTelegram(reqUrl.searchParams.get('channel') || 'AJA_Egypt', res);
  if (reqUrl.pathname === '/api/read') return handleRead(reqUrl.searchParams.get('url'), res);
  if (reqUrl.pathname === '/api/translate') return handleTranslate(reqUrl.searchParams.get('text'), reqUrl.searchParams.get('tl'), res);

  if (reqUrl.pathname === '/api/og') {
    const u = reqUrl.searchParams.get('url');
    if (!u) return sendJson(res, 400, { error: 'Missing url' });
    if (ogCache.has(u)) return sendJson(res, 200, ogCache.get(u));
    try {
      const { finalUrl, buffer } = await safeFetch(u, { headers: BROWSER_HEADERS, timeoutMs: 7000, maxBytes: 2 * 1024 * 1024, maxRedirects: 3 });
      const html = buffer.toString('utf8');
      const data = { image: extractMeta(html, 'property', 'og:image') || extractMeta(html, 'name', 'twitter:image'), finalUrl: finalUrl || u };
      ogCache.set(u, data);
      return sendJson(res, 200, data);
    } catch (err) {
      const status = err.message?.includes('Blocked') || err.message?.includes('Only http') ? 403 : 200;
      return sendJson(res, status, { image: null, finalUrl: u, ...(status === 403 ? { error: err.message } : {}) });
    }
  }

  if (reqUrl.pathname === '/api/img') {
    const imgUrl = reqUrl.searchParams.get('url') || '';
    const clean = sanitizeImageUrl(imgUrl);
    if (!clean) { res.writeHead(400); return res.end('Invalid image URL'); }
    try {
      const upstream = await fetch(clean, { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(8000) });
      if (!upstream.ok) { res.writeHead(502); return res.end('Upstream error'); }
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/')) { res.writeHead(415); return res.end('Not an image'); }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length > 5 * 1024 * 1024) { res.writeHead(413); return res.end('Image too large'); }
      res.writeHead(200, { 'Content-Type': ct, 'Cache-Control': 'public, max-age=86400' });
      return res.end(buf);
    } catch {
      res.writeHead(502);
      return res.end('Image fetch failed');
    }
  }

  if (reqUrl.pathname === '/api/proxy') {
    const u = reqUrl.searchParams.get('url');
    if (!u) return sendJson(res, 400, { error: 'Missing url' });
    if (proxyCache.has(u)) { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(proxyCache.get(u)); }
    try {
      const { res: upstream, buffer } = await safeFetch(u, { headers: BROWSER_HEADERS, timeoutMs: 8000, maxBytes: 2 * 1024 * 1024, maxRedirects: 3 });
      const text = buffer.toString('utf8');
      proxyCache.set(u, text);
      res.writeHead(200, { 'Content-Type': upstream.headers.get('content-type') || 'text/plain; charset=utf-8' });
      return res.end(text);
    } catch (err) {
      const status = err.message?.includes('Blocked') || err.message?.includes('Only http') ? 403 : 502;
      return sendJson(res, status, { error: err.message });
    }
  }

  return handleStatic(reqUrl, res);
});

const HOST = process.env.HOST || '127.0.0.1';
server.listen(PORT, HOST, () => {
  console.log(`Pulse V4 Portfolio Server running at http://${HOST}:${PORT}`);
});

function scheduleAutoRefresh() {
  const profile = readJsonSafe(DB_PATHS.profile, {});
  const mins = Number(profile.settings?.autoRefreshMins ?? 15);
  if (!Number.isFinite(mins) || mins <= 0) return;
  const intervalMs = Math.max(60_000, mins * 60_000);
  const timer = setInterval(() => {
    runBackgroundRefresh().catch(() => {});
  }, intervalMs);
  timer.unref();
}
scheduleAutoRefresh();

async function shutdown() {
  await flushAllWrites();
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
