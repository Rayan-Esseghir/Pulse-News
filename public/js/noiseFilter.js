/**
 * public/js/noiseFilter.js — Automatic Noise, Meme & Clickbait Detector (AR / EN / FR)
 * Shared by server.js (ingest) and client-side filtering.
 */

const MEME_FLAIRS = ['meme', 'humor', 'shitpost', 'funny', 'dank', 'circlejerk', 'satire'];

const CLICKBAIT_EN = [
  "you won't believe",
  'what happens next',
  'shocking reason',
  'doctors hate',
  'number ',
  'gone wrong',
  'must watch',
];

const CLICKBAIT_AR = [
  'لن تصدق',
  'شاهد بالفيديو',
  'مفاجأة صادمة',
  'رد فعل غير متوقع',
  'فضيحة',
  'لن تتخيل',
];

const CLICKBAIT_FR = [
  "vous n'allez pas croire",
  'la raison va vous choquer',
  'ce qui se passe ensuite',
  'incroyable mais vrai',
];

export function computeNoise(article) {
  const title = (article?.title || '').trim();
  const summary = (article?.summary || '').trim();
  const text = `${title} ${summary}`.toLowerCase();
  const source = (article?.sourceName || article?.source || '').toLowerCase();
  const platform = (article?.platform || '').toLowerCase();

  let score = 0;
  const reasons = [];

  // 1. Meme & low-effort social detection
  if (MEME_FLAIRS.some((f) => text.includes(f) || source.includes(f))) {
    score += 65;
    reasons.push('Meme / Humor flair');
  }

  const words = title.split(/\s+/).filter(Boolean);
  if (['reddit', 'bluesky', 'mastodon', 'telegram', 'x', 'instagram'].includes(platform) && words.length > 0 && words.length < 4) {
    score += 35;
    reasons.push('Ultra-short social post');
  }

  const emojiMatches = title.match(/[\u{1F300}-\u{1FAFF}]/gu) || [];
  if (emojiMatches.length >= 3) {
    score += 35;
    reasons.push('Emoji spam');
  }

  // 2. Clickbait templates (EN / AR / FR)
  for (const phrase of CLICKBAIT_EN) {
    if (text.includes(phrase)) {
      score += 45;
      reasons.push(`Clickbait (EN): "${phrase}"`);
      break;
    }
  }
  for (const phrase of CLICKBAIT_AR) {
    if (text.includes(phrase)) {
      score += 45;
      reasons.push(`Clickbait (AR): "${phrase}"`);
      break;
    }
  }
  for (const phrase of CLICKBAIT_FR) {
    if (text.includes(phrase)) {
      score += 45;
      reasons.push(`Clickbait (FR): "${phrase}"`);
      break;
    }
  }

  // 3. ALL CAPS or punctuation spam
  const capsWords = title.split(/\s+/).filter((w) => w.length >= 4 && /^[A-Z]+$/.test(w));
  if (capsWords.length >= 3) {
    score += 25;
    reasons.push('Excessive ALL CAPS');
  }
  if (/[!?]{3,}/.test(title)) {
    score += 25;
    reasons.push('Punctuation spam');
  }

  return {
    noiseScore: Math.min(100, score),
    noiseReason: reasons.join(' · ') || '',
  };
}
