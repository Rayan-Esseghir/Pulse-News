/**
 * server/extractor.js — Safe Article HTML Extraction & Strict Allowlist Sanitizer
 */

import { cleanText, decodeHtmlEntities, sanitizeImageUrl } from './parser.js';

const ALLOWED_TAGS = new Set([
  'p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'strong', 'b', 'em', 'i', 'a', 'img', 'br',
]);

const NOISE_ATTR_RE = /\b(share|social|related|recommend|newsletter|subscribe|comment|promo|sidebar|breadcrumb|cookie|popup|modal|nav|menu|footer|header|widget|advert|ad-slot|byline-share)\b/i;

function stripNoisyContainers(html) {
  let out = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|iframe|svg|form|button|nav|footer|aside|header)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');

  // Remove blocks with noisy class/id attributes (single-level safe pass)
  out = out.replace(/<(div|section|aside|ul)\b[^>]*(?:class|id)=["'][^"']*["'][^>]*>[\s\S]*?<\/\1>/gi, (match) => {
    const openTag = match.slice(0, match.indexOf('>') + 1);
    if (NOISE_ATTR_RE.test(openTag)) return ' ';
    return match;
  });

  return out;
}

function findPrimaryContainer(html) {
  const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  if (articleMatch && cleanText(articleMatch[1]).length > 250) {
    return articleMatch[1];
  }
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch && cleanText(mainMatch[1]).length > 250) {
    return mainMatch[1];
  }
  return html;
}

function scoreBlock(blockHtml) {
  const text = cleanText(blockHtml);
  if (text.length < 40) return -1;
  const linkText = [...blockHtml.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => cleanText(m[1]).length)
    .reduce((a, b) => a + b, 0);
  const linkRatio = linkText / Math.max(1, text.length);
  if (linkRatio > 0.55 && text.length < 300) return -1;
  const pCount = (blockHtml.match(/<p\b/gi) || []).length;
  return text.length * (1 - linkRatio * 0.7) + pCount * 40;
}

function resolveUrl(raw, baseUrl) {
  if (!raw) return null;
  try {
    const u = new URL(decodeHtmlEntities(raw.trim()), baseUrl);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
  } catch { /* ignore */ }
  return null;
}

function escapeAttr(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeText(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Strict allowlist sanitizer for extracted HTML.
 * Strips all tags not in ALLOWED_TAGS, removes all event handlers/styles/scripts,
 * and allows only http(s) href on <a> and http(s) src + alt on <img>.
 */
export function sanitizeArticleHtml(rawHtml, baseUrl = 'https://example.com') {
  if (!rawHtml) return '';
  // Remove dangerous tags with their contents first
  let html = rawHtml
    .replace(/<(script|style|iframe|object|embed|svg|math|form|textarea|select|button)\b[^>]*>[\s\S]*?<\/\1>/gi, '');

  const tokens = html.split(/(<[^>]+>)/g);
  const out = [];
  const openStack = [];

  for (const tok of tokens) {
    if (!tok) continue;
    if (!tok.startsWith('<')) {
      out.push(escapeText(decodeHtmlEntities(tok)));
      continue;
    }

    const closeMatch = tok.match(/^<\/\s*([a-z0-9]+)\s*>$/i);
    if (closeMatch) {
      const tag = closeMatch[1].toLowerCase();
      if (ALLOWED_TAGS.has(tag) && tag !== 'br' && tag !== 'img') {
        const idx = openStack.lastIndexOf(tag);
        if (idx !== -1) {
          while (openStack.length > idx) {
            out.push(`</${openStack.pop()}>`);
          }
        }
      }
      continue;
    }

    const openMatch = tok.match(/^<\s*([a-z0-9]+)(\s[^>]*)?\/?\s*>$/i);
    if (!openMatch) continue;
    const tag = openMatch[1].toLowerCase();
    const attrsStr = openMatch[2] || '';
    if (!ALLOWED_TAGS.has(tag)) continue;

    if (tag === 'br') {
      out.push('<br />');
      continue;
    }

    if (tag === 'img') {
      const srcMatch = attrsStr.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawSrc = srcMatch ? (srcMatch[1] || srcMatch[2] || srcMatch[3]) : '';
      const resolved = resolveUrl(rawSrc, baseUrl);
      const safeSrc = resolved ? sanitizeImageUrl(resolved) : null;
      if (!safeSrc) continue;
      const altMatch = attrsStr.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const alt = altMatch ? decodeHtmlEntities(altMatch[1] || altMatch[2] || '') : '';
      out.push(`<img src="${escapeAttr(safeSrc)}" alt="${escapeAttr(alt)}" loading="lazy" />`);
      continue;
    }

    if (tag === 'a') {
      const hrefMatch = attrsStr.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3]) : '';
      const safeHref = resolveUrl(rawHref, baseUrl);
      if (safeHref) {
        out.push(`<a href="${escapeAttr(safeHref)}" target="_blank" rel="noopener noreferrer">`);
        openStack.push('a');
      }
      continue;
    }

    out.push(`<${tag}>`);
    openStack.push(tag);
  }

  while (openStack.length > 0) {
    out.push(`</${openStack.pop()}>`);
  }

  return out.join('').trim();
}

export function extractArticleContent(rawHtml, baseUrl = 'https://example.com') {
  const stripped = stripNoisyContainers(rawHtml);
  const primary = findPrimaryContainer(stripped);

  // Extract candidate blocks: headings, paragraphs, lists, blockquotes, figures/images
  const blockRe = /<(h[1-4]|p|ul|ol|blockquote|figure)\b[^>]*>[\s\S]*?<\/\1>/gi;
  const blocks = [];
  let match;
  while ((match = blockRe.exec(primary)) !== null) {
    const tag = match[1].toLowerCase();
    const blockHtml = match[0];

    if (tag === 'figure') {
      const imgMatch = blockHtml.match(/<img\b[^>]*>/i);
      if (imgMatch) {
        const cleanImg = sanitizeArticleHtml(imgMatch[0], baseUrl);
        if (cleanImg) blocks.push(cleanImg);
      }
      continue;
    }

    if (tag.startsWith('h')) {
      const normalizedTag = tag === 'h1' ? 'h2' : tag;
      const text = cleanText(blockHtml);
      if (text.length >= 4 && text.length <= 200) {
        blocks.push(`<${normalizedTag}>${escapeText(text)}</${normalizedTag}>`);
      }
      continue;
    }

    if (tag === 'p') {
      const score = scoreBlock(blockHtml);
      if (score < 35) continue;
      const safe = sanitizeArticleHtml(blockHtml, baseUrl);
      if (safe && cleanText(safe).length >= 30) {
        blocks.push(safe);
      }
      continue;
    }

    if (tag === 'ul' || tag === 'ol' || tag === 'blockquote') {
      const score = scoreBlock(blockHtml);
      if (score < 25) continue;
      const safe = sanitizeArticleHtml(blockHtml, baseUrl);
      if (safe && cleanText(safe).length >= 20) {
        blocks.push(safe);
      }
    }
  }

  const contentHtml = blocks.slice(0, 60).join('\n');
  const paragraphs = blocks
    .filter((b) => b.startsWith('<p>'))
    .map((b) => cleanText(b))
    .filter(Boolean);

  const plainText = cleanText(contentHtml);
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;
  const readTimeMins = Math.max(1, Math.round(wordCount / 200));

  return {
    contentHtml,
    paragraphs,
    wordCount,
    readTimeMins,
  };
}
