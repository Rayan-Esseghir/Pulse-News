/**
 * server/parser.js — Tolerant Zero-Dependency XML Feed Parser (RSS 2.0, RSS 1.0/RDF, Atom)
 * Handles CDATA, namespaces, non-UTF-8 charsets, HTML entity decoding, Google News, YouTube, and URL canonicalization.
 */
import crypto from 'node:crypto';

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  deg: '°',
  middot: '·',
  bull: '•',
};

export function decodeHtmlEntities(str = '') {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m);
}

export function unwrapCdata(str = '') {
  if (!str) return '';
  return str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

export function cleanText(raw = '') {
  if (!raw || typeof raw !== 'string') return '';
  let s = unwrapCdata(raw);
  s = decodeHtmlEntities(s);
  s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  s = s.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  s = s.replace(/<[^>]+>/g, ' ');
  // Decode a second time for double-escaped feeds (e.g. Google News)
  s = decodeHtmlEntities(s);
  return s.replace(/\s+/g, ' ').trim();
}

export function cleanSummary(raw = '', maxLen = 220) {
  let s = cleanText(raw);
  if (!s) return null;
  s = s
    .replace(/\s*The post\b[\s\S]*?\bappeared first on\b[\s\S]*$/i, '')
    .replace(/\s*(?:Read [Mm]ore|Continue [Rr]eading|Click to read (?:the )?full story)\.{0,3}\s*$/i, '')
    .replace(/\]\]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const wordBoundary = cut.replace(/\s+\S*$/, '').trim();
  return `${wordBoundary || cut}…`;
}

export function canonicalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = decodeHtmlEntities(rawUrl.trim());
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    u.hostname = u.hostname.toLowerCase();
    u.hash = '';
    const toDelete = [];
    for (const [k] of u.searchParams) {
      const lk = k.toLowerCase();
      if (lk.startsWith('utm_') || lk === 'fbclid' || lk === 'gclid' || lk === 'mc_cid' || lk === 'mc_eid') {
        toDelete.push(k);
      }
    }
    for (const k of toDelete) u.searchParams.delete(k);
    let out = u.toString();
    if (out.endsWith('/') && u.pathname !== '/') {
      out = out.slice(0, -1);
    }
    return out;
  } catch {
    return '';
  }
}

export function makeArticleId(canonicalUrl) {
  return crypto.createHash('sha1').update(canonicalUrl).digest('hex').slice(0, 16);
}

export function extractYouTubeId(url = '') {
  if (!url) return '';
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return /^[\w-]{11}$/.test(id) ? id : '';
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/')[2] || '';
        return /^[\w-]{11}$/.test(id) ? id : '';
      }
      if (u.pathname.startsWith('/embed/') || u.pathname.startsWith('/v/')) {
        const id = u.pathname.split('/')[2] || '';
        return /^[\w-]{11}$/.test(id) ? id : '';
      }
      const v = u.searchParams.get('v') || '';
      return /^[\w-]{11}$/.test(v) ? v : '';
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizeImageUrl(rawUrl = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const decoded = decodeHtmlEntities(rawUrl.trim());
  const ytId = extractYouTubeId(decoded);
  if (ytId) return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
  try {
    const u = new URL(decoded);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    const lower = u.pathname.toLowerCase();
    if (lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.mov') || lower.includes('/embed/')) {
      return '';
    }
    return u.toString();
  } catch {
    return '';
  }
}

const FRENCH_STOPWORDS = new Set([
  'le', 'la', 'les', 'de', 'du', 'des', 'un', 'une', 'et', 'est', 'en', 'dans',
  'pour', 'par', 'sur', 'avec', 'plus', 'qui', 'que', 'au', 'aux', 'ce', 'cette',
  'son', 'sa', 'ses', 'nous', 'vous', 'ils', 'elles', 'mais', 'ou', 'donc', 'ni',
]);

export function detectLanguage(text = '', fallback = 'en') {
  if (!text) return fallback || 'en';
  const arMatches = text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || [];
  const latinMatches = text.match(/[A-Za-zÀ-ÿ]/g) || [];
  const total = arMatches.length + latinMatches.length;
  if (total > 0 && arMatches.length / total >= 0.25) {
    return 'ar';
  }
  if (latinMatches.length > 0) {
    const words = text.toLowerCase().split(/[^a-zà-ÿ]+/).filter(Boolean);
    let frHits = 0;
    for (const w of words) {
      if (FRENCH_STOPWORDS.has(w)) frHits++;
    }
    if (frHits >= 2 || (words.length > 0 && frHits / words.length >= 0.12)) {
      return 'fr';
    }
    // Check French diacritics
    if (/[éèêëàâäîïôöùûüçœæ]/i.test(text)) return 'fr';
    return 'en';
  }
  return fallback || 'en';
}

export function normalizeTitleForDedupe(title = '', lang = 'en') {
  let s = title.toLowerCase().trim();
  if (lang === 'ar') {
    s = s
      .replace(/[\u064B-\u065F\u0670]/g, '') // strip tashkeel
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه');
  } else {
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  return s.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function decodeFeedBuffer(buffer, contentTypeHeader = '') {
  let charset = '';
  const ctMatch = /charset\s*=\s*["']?([^"';\s]+)/i.exec(contentTypeHeader || '');
  if (ctMatch) charset = ctMatch[1].trim();
  if (!charset) {
    // Peek at first 256 bytes as latin1 for XML prolog encoding="..."
    const head = buffer.subarray(0, 256).toString('latin1');
    const xmlMatch = /<\?xml[^>]+encoding=["']([^"']+)["']/i.exec(head);
    if (xmlMatch) charset = xmlMatch[1].trim();
  }
  if (!charset) charset = 'utf-8';
  try {
    return new TextDecoder(charset, { fatal: false }).decode(buffer);
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  }
}

function getTagContent(block, tagNames) {
  for (const tag of tagNames) {
    const escaped = tag.replace(':', '\\:');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const m = re.exec(block);
    if (m && m[1]) return m[1];
  }
  return '';
}

function getAttr(tagStr, attrName) {
  const re = new RegExp(`${attrName}\\s*=\\s*["']([^"']+)["']`, 'i');
  const m = re.exec(tagStr);
  return m ? decodeHtmlEntities(m[1]) : '';
}

function extractAtomLink(block) {
  const links = block.match(/<link\b[^>]*>/gi) || [];
  let alternate = '';
  let fallback = '';
  for (const l of links) {
    const rel = getAttr(l, 'rel').toLowerCase();
    const href = getAttr(l, 'href');
    if (!href) continue;
    if (rel === 'alternate' || !rel) {
      alternate = href;
      break;
    }
    if (!fallback && rel !== 'self' && rel !== 'enclosure') {
      fallback = href;
    }
  }
  return alternate || fallback;
}

function extractImageFromBlock(block, linkUrl) {
  // 1. media:content / media:thumbnail / enclosure
  const mediaTags = block.match(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*>/gi) || [];
  for (const tag of mediaTags) {
    const url = getAttr(tag, 'url') || getAttr(tag, 'href');
    const type = getAttr(tag, 'type').toLowerCase();
    const medium = getAttr(tag, 'medium').toLowerCase();
    if (url && medium !== 'video' && medium !== 'audio' && (!type || type.startsWith('image/'))) {
      const clean = sanitizeImageUrl(url);
      if (clean) return clean;
    }
  }
  // 2. YouTube link
  const yt = sanitizeImageUrl(linkUrl);
  if (yt && yt.includes('i.ytimg.com')) return yt;

  // 3. <img src="..."> inside description or content:encoded
  const imgMatch = /<img[^>]+src=["']([^"']+)["']/i.exec(unwrapCdata(block));
  if (imgMatch && imgMatch[1]) {
    const clean = sanitizeImageUrl(imgMatch[1]);
    if (clean) return clean;
  }
  return '';
}

export function parseFeedXml(xmlText, source) {
  if (!xmlText || typeof xmlText !== 'string') return [];
  const items = [];
  const isAtom = /<feed[\s>]/i.test(xmlText) && /<entry[\s>]/i.test(xmlText);
  const blocks = isAtom
    ? (xmlText.match(/<entry\b[\s\S]*?<\/entry>/gi) || [])
    : (xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || []);

  const now = Date.now();
  const isGoogleNews = (source.url || '').includes('news.google.com');

  for (const block of blocks) {
    let rawTitle = cleanText(getTagContent(block, ['title']));
    if (!rawTitle) continue;

    // Extract link
    let rawLink = '';
    if (isAtom) {
      rawLink = extractAtomLink(block);
    } else {
      rawLink = cleanText(getTagContent(block, ['link']));
      if (!rawLink) {
        const guidTag = /<guid\b([^>]*)>([\s\S]*?)<\/guid>/i.exec(block);
        if (guidTag) {
          const isPerma = getAttr(guidTag[1], 'isPermaLink').toLowerCase();
          if (isPerma !== 'false') {
            rawLink = cleanText(guidTag[2]);
          }
        }
      }
    }

    const canonicalUrl = canonicalizeUrl(rawLink);
    if (!canonicalUrl) continue; // Never store url "#" or invalid URLs

    // Google News: extract real publisher from <source> or " - Source" suffix, keep headline only
    let publisher = source.name;
    if (isGoogleNews) {
      const srcTag = cleanText(getTagContent(block, ['source']));
      if (srcTag) {
        publisher = srcTag;
        const suffix = ` - ${srcTag}`;
        if (rawTitle.endsWith(suffix)) {
          rawTitle = rawTitle.slice(0, -suffix.length).trim();
        }
      } else {
        const dashIdx = rawTitle.lastIndexOf(' - ');
        if (dashIdx > 0) {
          publisher = rawTitle.slice(dashIdx + 3).trim() || publisher;
          rawTitle = rawTitle.slice(0, dashIdx).trim();
        }
      }
    }

    // Summary & content:encoded
    const contentEncoded = getTagContent(block, ['content:encoded', 'content']);
    const descRaw = getTagContent(block, ['description', 'summary', 'media:description']);
    const summary = isGoogleNews ? null : (cleanSummary(descRaw) || cleanSummary(contentEncoded));

    // Dates: use fetch time with dateEstimated: true for missing or future dates
    const rawDate = cleanText(getTagContent(block, ['pubDate', 'published', 'updated', 'dc:date', 'date']));
    let publishedAt = Date.parse(rawDate);
    let dateEstimated = false;
    if (!Number.isFinite(publishedAt) || publishedAt <= 0 || publishedAt > now) {
      publishedAt = now;
      dateEstimated = true;
    }

    const image = extractImageFromBlock(block, canonicalUrl);
    const videoId = extractYouTubeId(canonicalUrl) || undefined;
    const isShort = /youtube\.com\/shorts\//i.test(canonicalUrl);
    const lang = detectLanguage(`${rawTitle} ${summary || ''}`, source.lang || 'en');
    const id = makeArticleId(canonicalUrl);

    items.push({
      id,
      title: rawTitle,
      summary,
      url: canonicalUrl,
      image,
      ...(videoId ? { videoId } : {}),
      ...(isShort ? { isShort: true } : {}),
      sourceId: source.id,
      sourceName: publisher,
      sources: [publisher],
      topic: source.topic || 'general',
      lang,
      region: source.region || 'GLOBAL',
      type: source.type || 'news',
      platform: source.platform || (videoId ? 'youtube' : 'rss'),
      publishedAt,
      dateEstimated,
      dateApprox: dateEstimated,
      firstSeenAt: now,
      engagement: 0,
      clusterId: id,
      clusterSize: 1,
      clusterSources: [publisher],
    });
  }

  return items;
}
