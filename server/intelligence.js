/**
 * server/intelligence.js — Server-Side Clustering, Breaking Detection & Trends History
 */
import { normalizeTitleForDedupe } from './parser.js';

const ENTITY_MAP = new Map([
  ['الجزائر', 'algeria'], ['algérie', 'algeria'], ['algerie', 'algeria'], ['algeria', 'algeria'], ['dz', 'algeria'],
  ['تبون', 'tebboune'], ['tebboune', 'tebboune'],
  ['غزة', 'gaza'], ['gaza', 'gaza'],
  ['فلسطين', 'palestine'], ['palestine', 'palestine'],
  ['الذكاء', 'ai'], ['ia', 'ai'], ['ai', 'ai'], ['openai', 'openai'], ['chatgpt', 'openai'],
  ['النفط', 'oil'], ['petrole', 'oil'], ['pétrole', 'oil'], ['oil', 'oil'],
  ['بتكوين', 'bitcoin'], ['bitcoin', 'bitcoin'], ['btc', 'bitcoin'],
  ['أوروبا', 'europe'], ['europe', 'europe'],
]);

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'at', 'by', 'from', 'as', 'is', 'are', 'was', 'were',
  'le', 'la', 'les', 'de', 'du', 'des', 'un', 'une', 'et', 'en', 'dans', 'pour', 'par', 'sur', 'avec', 'est', 'sont',
  'في', 'من', 'على', 'إلى', 'عن', 'مع', 'هذا', 'هذه', 'التي', 'الذي', 'أن', 'إن', 'كان', 'كانت', 'ما', 'لا', 'بعد', 'قبل',
]);

export function tokenizeTitle(title = '', lang = 'en') {
  const norm = normalizeTitleForDedupe(title, lang);
  const tokens = new Set();
  for (const raw of norm.split(' ')) {
    if (!raw || raw.length < 2) continue;
    let w = raw;
    if (lang === 'ar' && w.startsWith('ال') && w.length > 4) w = w.slice(2);
    if (STOPWORDS.has(w)) continue;
    tokens.add(ENTITY_MAP.get(w) || w);
  }
  return tokens;
}

export function clusterArticlesServer(articles) {
  const cutoff48h = Date.now() - 48 * 3600_000;
  const inverted = new Map();
  const tokenSets = new Map();

  for (let i = 0; i < articles.length; i++) {
    const a = articles[i];
    if ((a.publishedAt || 0) < cutoff48h) continue;
    const toks = tokenizeTitle(a.title, a.lang);
    if (toks.size < 2) continue;
    tokenSets.set(i, toks);
    for (const t of toks) {
      if (!inverted.has(t)) inverted.set(t, []);
      inverted.get(t).push(i);
    }
  }

  const assigned = new Map(); // index -> clusterRootIndex
  for (const [i, toksA] of tokenSets) {
    if (assigned.has(i)) continue;
    assigned.set(i, i);
    const candidates = new Set();
    for (const t of toksA) {
      for (const idx of inverted.get(t) || []) {
        if (idx > i && !assigned.has(idx)) candidates.add(idx);
      }
    }
    for (const j of candidates) {
      const toksB = tokenSets.get(j);
      let inter = 0;
      for (const t of toksA) if (toksB.has(t)) inter++;
      const union = toksA.size + toksB.size - inter;
      if (union > 0 && inter / union >= 0.42) {
        assigned.set(j, i);
      }
    }
  }

  const groups = new Map();
  for (const [idx, root] of assigned) {
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(idx);
  }

  for (const [root, indices] of groups) {
    const rootArt = articles[root];
    const sources = Array.from(new Set(indices.map((idx) => articles[idx].sourceName || articles[idx].source).filter(Boolean)));
    for (const idx of indices) {
      articles[idx].clusterId = rootArt.id;
      articles[idx].clusterSize = sources.length;
      articles[idx].clusterSources = sources;
    }
  }
  return articles;
}

export function detectBreaking(articles, watchlist = []) {
  const cutoff30m = Date.now() - 30 * 60_000;
  const watchLower = watchlist.map((w) => w.toLowerCase()).filter(Boolean);
  for (const a of articles) {
    const recent = (a.publishedAt || 0) >= cutoff30m;
    const multiSource = (a.clusterSize || 1) >= 4;
    const watchHit = watchLower.some((w) => (a.title || '').toLowerCase().includes(w));
    a.isBreaking = Boolean(recent && (multiSource || watchHit));
  }
  return articles;
}

export function extractTrendsSnapshot(articles) {
  const counts = new Map();
  const cutoff24h = Date.now() - 24 * 3600_000;
  for (const a of articles) {
    if ((a.publishedAt || 0) < cutoff24h) continue;
    const toks = tokenizeTitle(a.title, a.lang);
    for (const t of toks) {
      counts.set(t, (counts.get(t) || 0) + 1);
    }
  }
  const top = Array.from(counts.entries())
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([term, count]) => ({ term, count }));

  return { ts: Date.now(), top };
}
