/**
 * js/trends.js — Live Trending Hashtags, AR/EN/FR Words & Bigrams Cloud, Google Trends & Story Clustering
 */

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'from', 'this', 'are', 'was', 'were', 'will', 'have', 'has',
  'after', 'over', 'into', 'about', 'more', 'new', 'how', 'why', 'what', 'when', 'who', 'their',
  'les', 'des', 'pour', 'dans', 'une', 'sur', 'avec', 'par', 'est', 'sont', 'qui', 'que', 'plus',
  'في', 'من', 'على', 'إلى', 'عن', 'مع', 'هذا', 'هذه', 'التي', 'الذي', 'بعد', 'قبل', 'بين', 'كما', 'أو', 'أن',
]);

export function extractTrendingIntelligence(articles) {
  const wordMap = new Map();
  const hashtagMap = new Map();

  articles.forEach((art) => {
    const text = `${art.title} ${art.summary || ''}`;
    const tags = text.match(/#[\p{L}\p{N}_]{2,}/gu) || [];
    tags.forEach((t) => {
      const key = t.toLowerCase();
      if (!hashtagMap.has(key)) hashtagMap.set(key, { label: t, count: 0, sources: new Set() });
      const e = hashtagMap.get(key);
      e.count += 1;
      e.sources.add(art.source);
    });

    const words = art.title
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOPWORDS.has(w.toLowerCase()));

    const seen = new Set();
    words.forEach((w) => {
      const k = w.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      if (!wordMap.has(k)) wordMap.set(k, { label: w, count: 0, sources: new Set() });
      const e = wordMap.get(k);
      e.count += 1;
      e.sources.add(art.source);
    });
  });

  const topWords = [...wordMap.values()]
    .filter((w) => w.sources.size >= 2 || w.count >= 3)
    .sort((a, b) => b.sources.size * 3 + b.count - (a.sources.size * 3 + a.count))
    .slice(0, 14)
    .map((w) => ({ label: w.label, count: w.count, sourceCount: w.sources.size }));

  const topHashtags = [...hashtagMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)
    .map((h) => ({ label: h.label, count: h.count, sourceCount: h.sources.size }));

  return { topWords, topHashtags };
}

export function clusterArticles(articles) {
  const clusters = new Map();
  const tokenized = articles.map((a) => ({
    art: a,
    tokens: new Set(
      a.title.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOPWORDS.has(w))
    ),
  }));

  for (let i = 0; i < tokenized.length; i += 1) {
    const base = tokenized[i];
    const related = [base.art];
    for (let j = 0; j < tokenized.length; j += 1) {
      if (i === j || tokenized[j].art.source === base.art.source) continue;
      let overlap = 0;
      base.tokens.forEach((t) => { if (tokenized[j].tokens.has(t)) overlap += 1; });
      const union = base.tokens.size + tokenized[j].tokens.size - overlap;
      if (union > 0 && overlap / union >= 0.35) related.push(tokenized[j].art);
    }
    clusters.set(base.art.id, related);
  }
  return clusters;
}
