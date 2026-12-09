/**
 * server/ingest.js — Conditional GET, Retry, Health Tracking & Feed Auto-Discovery
 */
import { cleanSummary, cleanText, decodeFeedBuffer, parseFeedXml } from './parser.js';

export function sanitizeCachedArticles(articles = []) {
  let changed = false;
  const cleaned = articles.map((a) => {
    if (!a || typeof a !== 'object') return a;
    const nextTitle = a.title ? cleanText(a.title) : a.title;
    const nextSummary = a.summary ? cleanSummary(a.summary) : a.summary;
    const nextSource = a.sourceName ? cleanText(a.sourceName) : a.sourceName;
    if (nextTitle !== a.title || nextSummary !== a.summary || nextSource !== a.sourceName) {
      changed = true;
      return {
        ...a,
        title: nextTitle,
        summary: nextSummary,
        sourceName: nextSource,
      };
    }
    return a;
  });
  return { articles: cleaned, changed };
}

async function fetchWithRetry(url, headers, retries = 1) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

export async function fetchSourceWithHealth(source, baseHeaders) {
  const start = Date.now();
  const headers = { ...baseHeaders };
  if (source.etag) headers['If-None-Match'] = source.etag;
  if (source.lastModified) headers['If-Modified-Since'] = source.lastModified;

  try {
    const res = await fetchWithRetry(source.url, headers, 1);
    const latencyMs = Date.now() - start;

    if (res.status === 304) {
      source.failStreak = 0;
      source.health = {
        status: 'ok',
        http: 304,
        latencyMs,
        avgLatency: source.health?.avgLatency ? Math.round((source.health.avgLatency + latencyMs) / 2) : latencyMs,
        lastSuccess: Date.now(),
        itemsPerFetch: source.health?.itemsPerFetch ?? 0,
        lastError: null,
      };
      return { ok: true, items: [], notModified: true, health: source.health };
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const etag = res.headers.get('etag');
    const lastMod = res.headers.get('last-modified');
    if (etag) source.etag = etag;
    if (lastMod) source.lastModified = lastMod;

    const buf = Buffer.from(await res.arrayBuffer());
    const text = decodeFeedBuffer(buf, res.headers.get('content-type') || '');
    const items = parseFeedXml(text, source);

    source.failStreak = 0;
    source.health = {
      status: items.length === 0 ? 'empty' : 'ok',
      http: res.status,
      latencyMs,
      avgLatency: source.health?.avgLatency ? Math.round((source.health.avgLatency + latencyMs) / 2) : latencyMs,
      lastSuccess: Date.now(),
      itemsPerFetch: items.length,
      count: items.length,
      lastError: null,
    };
    return { ok: true, items, health: source.health };
  } catch (err) {
    const latencyMs = Date.now() - start;
    source.failStreak = (source.failStreak || 0) + 1;
    let status = 'error';
    if (source.failStreak >= 10) {
      status = 'dead';
      source.enabled = false; // Auto-pause dead sources
    } else if (source.failStreak >= 3) {
      status = 'degraded';
    }
    source.health = {
      ...(source.health || {}),
      status,
      http: 0,
      latencyMs,
      count: 0,
      lastError: err.message,
      error: err.message,
    };
    return { ok: false, items: [], health: source.health };
  }
}

export async function discoverFeed(siteUrl, baseHeaders) {
  const res = await fetch(siteUrl, { headers: baseHeaders, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text();

  let feedUrl = siteUrl;
  if (!ct.includes('xml') && !text.trimStart().startsWith('<?xml') && !/<rss|<feed/i.test(text.slice(0, 500))) {
    const linkMatch = /<link[^>]+rel=["']alternate["'][^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/i.exec(text)
      || /<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]+rel=["']alternate["'][^>]*>/i.exec(text);
    if (!linkMatch) throw new Error('No RSS/Atom feed link found on page');
    const hrefMatch = /href=["']([^"']+)["']/i.exec(linkMatch[0]);
    if (!hrefMatch) throw new Error('Feed link missing href');
    feedUrl = new URL(hrefMatch[1], siteUrl).toString();
  }

  const feedRes = await fetch(feedUrl, { headers: baseHeaders, signal: AbortSignal.timeout(9000) });
  if (!feedRes.ok) throw new Error(`Feed HTTP ${feedRes.status}`);
  const buf = Buffer.from(await feedRes.arrayBuffer());
  const xml = decodeFeedBuffer(buf, feedRes.headers.get('content-type') || '');
  const preview = parseFeedXml(xml, { id: 'preview', name: new URL(feedUrl).hostname, url: feedUrl, topic: 'general' }).slice(0, 5);
  return { feedUrl, preview };
}
