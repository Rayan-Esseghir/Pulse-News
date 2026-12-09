/**
 * js/filters.js — Multi-Facet Filter Workbench, Boolean Search, Signal-to-Noise & Custom Rules
 */
import { computeNoise } from './noiseFilter.js';
import { getSourceSignalTier } from './feeds.js';
import { rankArticles } from './ranker.js';

export const STARTER_RULES = [
  {
    id: 'rule-hide-memes',
    name: 'Hide Meme & Humor Flairs',
    enabled: true,
    field: 'text',
    op: 'contains',
    value: 'meme,shitpost,circlejerk',
    action: 'hide',
  },
  {
    id: 'rule-promote-dz',
    name: 'Promote Algeria Major News to Important',
    enabled: true,
    field: 'region',
    op: 'equals',
    value: 'DZ',
    action: 'promote',
  },
  {
    id: 'rule-hide-gossip',
    name: 'Hide Celebrity Gossip',
    enabled: true,
    field: 'text',
    op: 'contains',
    value: 'kardashian,celebrity gossip,red carpet',
    action: 'hide',
  },
];

export function evaluateCustomRules(article, rules = []) {
  const text = `${article.title || ''} ${article.summary || ''}`.toLowerCase();
  let hidden = false;
  let promoted = false;
  let customBadge = null;

  for (const r of rules) {
    if (!r || r.enabled === false) continue;
    let matched = false;
    const val = String(r.value || '').toLowerCase();
    if (r.field === 'text') {
      const kws = val.split(',').map((k) => k.trim()).filter(Boolean);
      const hasAny = kws.some((k) => text.includes(k));
      matched = r.op === 'not_contains' ? !hasAny : hasAny;
    } else if (r.field === 'topic') {
      matched = (article.topic || '').toLowerCase() === val;
    } else if (r.field === 'platform') {
      matched = (article.platform || '').toLowerCase() === val;
    } else if (r.field === 'source') {
      matched = (article.sourceName || article.source || '').toLowerCase().includes(val);
    } else if (r.field === 'lang') {
      matched = (article.lang || '').toLowerCase() === val;
    } else if (r.field === 'region') {
      matched = (article.region || '').toLowerCase() === val;
    } else if (r.field === 'hasImage') {
      matched = Boolean(article.image) === (val === 'true');
    }

    if (matched) {
      if (r.action === 'hide') hidden = true;
      if (r.action === 'promote') promoted = true;
      if (r.action === 'badge') customBadge = { label: r.badgeLabel || r.name, color: r.badgeColor || '#eab308' };
    }
  }
  return { hidden, promoted, customBadge };
}

export function isImportantArticle(article, profile, clusters) {
  const noise = article.noiseScore ?? computeNoise(article).noiseScore;
  if (noise >= 30) return false;
  if (article._rulePromoted) return true;
  const clusterSize = article.clusterSize || clusters?.get(article.id)?.size || 1;
  if (clusterSize >= 2) return true;
  const tier = getSourceSignalTier(article.sourceName || article.source, article.platform);
  if (tier === 1) return true;
  const watchlist = (profile?.watchlist || []).map((w) => w.toLowerCase());
  if (watchlist.some((w) => `${article.title} ${article.summary || ''}`.toLowerCase().includes(w))) return true;
  return false;
}

export const SMART_VIEWS = [
  { id: 'sv-dz-morning', name: 'Algeria Morning Brief', filters: { topic: 'algeria', timeWindow: '24h', sort: 'newest' } },
  { id: 'sv-ai-cyber', name: 'AI & Cyber', filters: { topics: ['ai', 'cyber'], sort: 'trending' } },
  { id: 'sv-viral-social', name: 'Social Pulse', filters: { platforms: ['instagram', 'x', 'reddit', 'bluesky', 'mastodon', 'telegram', 'youtube'], sort: 'engagement' } },
  { id: 'sv-sports', name: 'Football & Sports', filters: { topic: 'sports', sort: 'newest' } },
  { id: 'sv-markets', name: 'Markets & Tech', filters: { topics: ['finance', 'tech'], sort: 'clustered' } },
];

export function matchesBooleanQuery(article, rawQuery, { bookmarks = new Set(), readSet = new Set() } = {}) {
  if (!rawQuery) return true;
  const q = rawQuery.trim();
  const srcName = (article.sourceName || article.source || '').toLowerCase();
  const hay = `${article.title} ${article.summary || ''} ${srcName}`.toLowerCase();

  const tokens = q.match(/"[^"]+"|\S+/g) || [];
  for (const tok of tokens) {
    const lower = tok.toLowerCase();
    if (lower.startsWith('source:')) {
      if (!srcName.includes(lower.slice(7).replace(/^"|"$/g, ''))) return false;
    } else if (lower.startsWith('-source:')) {
      if (srcName.includes(lower.slice(8).replace(/^"|"$/g, ''))) return false;
    } else if (lower.startsWith('topic:')) {
      if ((article.topic || '').toLowerCase() !== lower.slice(6)) return false;
    } else if (lower.startsWith('region:')) {
      if ((article.region || '').toLowerCase() !== lower.slice(7)) return false;
    } else if (lower.startsWith('lang:')) {
      if ((article.lang || 'en').toLowerCase() !== lower.slice(5)) return false;
    } else if (lower === 'is:unread') {
      if (readSet.has(article.id)) return false;
    } else if (lower === 'is:saved') {
      if (!bookmarks.has(article.id)) return false;
    } else if (lower === 'has:image') {
      if (!article.image) return false;
    } else if (lower.startsWith('-') && lower.length > 1) {
      if (hay.includes(lower.slice(1).replace(/^"|"$/g, ''))) return false;
    } else if (lower === 'or') {
      continue;
    } else {
      const clean = lower.replace(/^"|"$/g, '');
      if (!hay.includes(clean)) return false;
    }
  }
  return true;
}

export function applyFiltersAndSort(articles, state, profile, clusters) {
  const now = Date.now();
  const timeLimits = { '1h': 3600000, '6h': 21600000, '24h': 86400000, '3d': 259200000, '7d': 604800000 };
  const maxAge = timeLimits[state.timeWindow] || Infinity;
  const bookmarks = new Set((profile.bookmarks || []).map((b) => b.id));
  const readSet = new Set(profile.readHistory || []);
  const mutedWords = (profile.mutedWords || []).map((w) => w.toLowerCase());
  const mutedSources = new Set((profile.mutedSources || []).map((s) => String(s).toLowerCase()));
  const watchlist = (profile.watchlist || []).map((w) => w.toLowerCase());

  const customRules = profile.customRules || STARTER_RULES;
  const allowedNoise = new Set(state.allowedNoiseIds || []);
  const cleanFeed = state.cleanFeed !== false;
  const hiddenNoisy = [];

  let list = articles.filter((a) => {
    const srcName = a.sourceName || a.source || '';
    if (mutedSources.has(srcName.toLowerCase()) || (a.sourceId && mutedSources.has(String(a.sourceId).toLowerCase()))) return false;

    // Noise & Clickbait filter
    if (a.noiseScore === undefined) {
      const n = computeNoise(a);
      a.noiseScore = n.noiseScore;
      a.noiseReason = n.noiseReason;
    }
    if (cleanFeed && a.noiseScore >= 40 && !allowedNoise.has(a.id)) {
      hiddenNoisy.push(a);
      return false;
    }

    // Custom rules
    const ruleRes = evaluateCustomRules(a, customRules);
    if (ruleRes.hidden) return false;
    a._rulePromoted = ruleRes.promoted;
    a._customBadge = ruleRes.customBadge;
    a._isImportant = isImportantArticle(a, profile, clusters);

    if (state.view === 'today') {
      if (a.isShort === true) return false;
      if (a.videoId || a.platform === 'youtube') return false;
    }

    if (state.topic === 'important' && !a._isImportant) return false;
    if (Array.isArray(state.topics) && state.topics.length > 0 && !state.topics.includes(a.topic)) return false;
    if (Array.isArray(state.platforms) && state.platforms.length > 0 && !state.platforms.includes(a.platform)) return false;
    const hay = `${a.title} ${a.summary || ''}`.toLowerCase();
    if (mutedWords.some((w) => hay.includes(w))) return false;
    if (now - (a.publishedAt || now) > maxAge) return false;
    if (state.region !== 'all' && a.region !== state.region) return false;
    if (state.lang !== 'all' && a.lang !== state.lang) return false;
    if (state.topic !== 'all' && state.topic !== 'important' && a.topic !== state.topic) return false;
    if (state.platform !== 'all' && a.platform !== state.platform) return false;
    if (state.onlyWithImage && !a.image) return false;
    if (state.onlyWithVideo && !a.videoId && a.platform !== 'youtube') return false;
    if (state.onlyUnread && readSet.has(a.id)) return false;
    if (state.onlyWatchlist && !watchlist.some((w) => hay.includes(w))) return false;
    if (state.onlyClustered && (a.clusterSize || 1) < 2) return false;
    if (state.view === 'saved' && !bookmarks.has(a.id)) return false;
    if (!matchesBooleanQuery(a, state.searchQuery)) return false;
    return true;
  });

  if (state.sort === 'newest') {
    list.sort((a, b) => {
      const estA = Boolean(a.dateEstimated || a.dateApprox);
      const estB = Boolean(b.dateEstimated || b.dateApprox);
      if (estA !== estB) return estA ? 1 : -1;
      return b.publishedAt - a.publishedAt;
    });
  } else if (state.sort === 'clustered') {
    list.sort((a, b) => (b.clusterSize || 1) - (a.clusterSize || 1) || b.publishedAt - a.publishedAt);
  } else if (state.sort === 'engagement') {
    list.sort((a, b) => (b.engagement || 0) - (a.engagement || 0) || b.publishedAt - a.publishedAt);
  } else if (state.sort === 'az') {
    list.sort((a, b) => (a.sourceName || a.source || '').localeCompare(b.sourceName || b.source || ''));
  } else {
    // Smart Pulse: BM25F + Gravity Decay + MMR Diversity
    list = rankArticles(list, {
      watchlist: profile.watchlist || [],
      searchQuery: state.searchQuery || '',
      clusters,
      now,
    });
  }
  list._hiddenNoisy = hiddenNoisy;
  return list;
}
