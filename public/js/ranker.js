/**
 * public/js/ranker.js — BM25F + Hacker News Gravity Decay + MMR Diversity Reranker
 */
import { getSourceSignalTier } from './feeds.js';

export function tokenize(text = '') {
  if (!text) return [];
  const norm = String(text)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return norm.split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 2);
}

export function buildBM25FIndex(articles) {
  const N = Math.max(1, articles.length);
  const df = new Map();
  let totalTitleLen = 0;
  let totalSummaryLen = 0;

  const docs = articles.map((a) => {
    const titleToks = tokenize(a.title || '');
    const summaryToks = tokenize(a.summary || '');
    totalTitleLen += titleToks.length;
    totalSummaryLen += summaryToks.length;

    const titleTf = new Map();
    for (const t of titleToks) titleTf.set(t, (titleTf.get(t) || 0) + 1);

    const summaryTf = new Map();
    for (const t of summaryToks) summaryTf.set(t, (summaryTf.get(t) || 0) + 1);

    const seen = new Set([...titleToks, ...summaryToks]);
    for (const t of seen) df.set(t, (df.get(t) || 0) + 1);

    return { titleTf, summaryTf, titleLen: titleToks.length, summaryLen: summaryToks.length, titleSet: new Set(titleToks) };
  });

  return {
    N,
    df,
    avgTitleLen: totalTitleLen / N || 1,
    avgSummaryLen: totalSummaryLen / N || 1,
    docs,
  };
}

export function scoreBM25F(doc, queryTokens, index, { k1 = 1.2, b = 0.75, titleWeight = 2.5 } = {}) {
  if (!queryTokens.length) return 0;
  let score = 0;
  for (const q of queryTokens) {
    const df = index.df.get(q) || 0;
    const idf = Math.log(1 + (index.N - df + 0.5) / (df + 0.5));
    const tfTitle = (doc.titleTf.get(q) || 0) * titleWeight / (1 - b + b * (doc.titleLen / index.avgTitleLen));
    const tfSummary = (doc.summaryTf.get(q) || 0) / (1 - b + b * (doc.summaryLen / index.avgSummaryLen));
    const pseudoTf = tfTitle + tfSummary;
    if (pseudoTf > 0) {
      score += idf * ((pseudoTf * (k1 + 1)) / (pseudoTf + k1));
    }
  }
  return score;
}

export function rankArticles(articles, { watchlist = [], searchQuery = '', clusters = null, now = Date.now() } = {}) {
  if (!articles.length) return [];
  const index = buildBM25FIndex(articles);
  const queryTokens = tokenize(`${watchlist.join(' ')} ${searchQuery}`);

  const scored = articles.map((a, i) => {
    const doc = index.docs[i];
    const bm25f = scoreBM25F(doc, queryTokens, index);
    const tier = getSourceSignalTier(a.sourceName || a.source, a.platform);
    const tierBase = tier === 1 ? 45 : tier === 2 ? 30 : 18;
    const clusterSize = a.clusterSize || clusters?.get(a.id)?.length || 1;
    const consensus = 22 * Math.log2(Math.max(1, clusterSize));
    const urgency = a.isBreaking ? 15 : 0;
    const noisePenalty = (a.noiseScore || 0) >= 30 ? -50 : 0;

    const isEst = Boolean(a.dateEstimated || a.dateApprox);
    const authorityP = Math.max(1, tierBase + consensus + bm25f * 12 + urgency + noisePenalty + (isEst ? -15 : 0));
    const ageHours = Math.max(isEst ? 12 : 0, (now - (a.publishedAt || now)) / 3600000);
    const decayedScore = authorityP / Math.pow(ageHours + 2, 1.8);

    a._titleSet = doc.titleSet;
    a._rankBreakdown = {
      bm25f: +bm25f.toFixed(2),
      authorityP: +authorityP.toFixed(1),
      ageHours: +ageHours.toFixed(1),
      decayedScore: +decayedScore.toFixed(2),
      diversityAdj: 0,
      finalScore: +decayedScore.toFixed(2),
    };
    return a;
  });

  scored.sort((a, b) => b._rankBreakdown.decayedScore - a._rankBreakdown.decayedScore);

  // MMR Diversity Interleaving on top 60
  const topK = Math.min(60, scored.length);
  const pool = scored.slice(0, topK);
  const rest = scored.slice(topK);
  const selected = [];
  const lambda = 0.72;

  while (pool.length > 0) {
    let bestIdx = 0;
    let bestMmr = -Infinity;
    const recent = selected.slice(-3);

    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i];
      const base = cand._rankBreakdown.decayedScore;
      let maxSim = 0;

      for (const prev of recent) {
        let sim = 0;
        if (cand.topic && cand.topic === prev.topic) sim += 0.35;
        if ((cand.sourceName || cand.source) === (prev.sourceName || prev.source)) sim += 0.35;
        if (cand._titleSet && prev._titleSet) {
          let inter = 0;
          for (const t of cand._titleSet) if (prev._titleSet.has(t)) inter++;
          const union = cand._titleSet.size + prev._titleSet.size - inter;
          if (union > 0) sim += 0.3 * (inter / union);
        }
        if (sim > maxSim) maxSim = sim;
      }

      const mmr = lambda * base - (1 - lambda) * maxSim * (base + 10);
      if (mmr > bestMmr) {
        bestMmr = mmr;
        bestIdx = i;
      }
    }

    const picked = pool.splice(bestIdx, 1)[0];
    picked._rankBreakdown.diversityAdj = +(bestMmr - picked._rankBreakdown.decayedScore).toFixed(2);
    picked._rankBreakdown.finalScore = +bestMmr.toFixed(2);
    selected.push(picked);
  }

  return [...selected, ...rest];
}
