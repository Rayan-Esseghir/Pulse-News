/**
 * js/reader.js — Full-Article Reader Fetch, Safe DOM Sanitizer & Chunked Translation
 */

const ALLOWED_TAGS = new Set([
  'p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'strong', 'b', 'em', 'i', 'a', 'img', 'br',
]);

function isSafeHttpUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Strictly sanitizes HTML via DOMParser and builds safe DOM nodes.
 * Never assigns untrusted HTML to innerHTML.
 */
export function renderSafeHtmlToElement(rawHtml, targetEl) {
  targetEl.textContent = '';
  if (!rawHtml) return;

  const doc = new DOMParser().parseFromString(String(rawHtml), 'text/html');

  const sanitizeNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const tag = node.tagName.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      if (['script', 'style', 'iframe', 'object', 'embed', 'svg', 'noscript', 'form'].includes(tag)) {
        return null;
      }
      const frag = document.createDocumentFragment();
      for (const child of node.childNodes) {
        const cleanChild = sanitizeNode(child);
        if (cleanChild) frag.appendChild(cleanChild);
      }
      return frag;
    }

    if (tag === 'br') {
      return document.createElement('br');
    }

    if (tag === 'img') {
      const src = node.getAttribute('src');
      if (!isSafeHttpUrl(src)) return null;
      const img = document.createElement('img');
      img.src = src;
      img.alt = node.getAttribute('alt') || '';
      img.loading = 'lazy';
      return img;
    }

    const el = document.createElement(tag);
    if (tag === 'a') {
      const href = node.getAttribute('href');
      if (isSafeHttpUrl(href)) {
        el.href = href;
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
      }
    }

    for (const child of node.childNodes) {
      const cleanChild = sanitizeNode(child);
      if (cleanChild) el.appendChild(cleanChild);
    }
    return el;
  };

  for (const child of doc.body.childNodes) {
    const clean = sanitizeNode(child);
    if (clean) targetEl.appendChild(clean);
  }
}

export function estimateReadTime(text = '', wordCount = 0) {
  const words = wordCount || (String(text).trim() ? String(text).trim().split(/\s+/).length : 0);
  return Math.max(1, Math.round(words / 200));
}

export async function fetchFullArticle(url) {
  const res = await fetch(`/api/read?url=${encodeURIComponent(url)}`);
  if (!res.ok) throw new Error('Reader extraction failed');
  return res.json();
}

export async function translateTextApi(text, targetLang) {
  if (!text || targetLang === 'off') return text;
  const CHUNK_SIZE = 900;
  const chunks = [];
  let remaining = String(text);

  while (remaining.length > 0) {
    if (remaining.length <= CHUNK_SIZE) {
      chunks.push(remaining);
      break;
    }
    let splitAt = remaining.lastIndexOf('\n', CHUNK_SIZE);
    if (splitAt < CHUNK_SIZE * 0.4) splitAt = remaining.lastIndexOf('. ', CHUNK_SIZE);
    if (splitAt < CHUNK_SIZE * 0.4) splitAt = remaining.lastIndexOf(' ', CHUNK_SIZE);
    if (splitAt <= 0) splitAt = CHUNK_SIZE;
    chunks.push(remaining.slice(0, splitAt + 1));
    remaining = remaining.slice(splitAt + 1);
  }

  const translatedChunks = [];
  for (const chunk of chunks) {
    try {
      const res = await fetch(`/api/translate?text=${encodeURIComponent(chunk)}&tl=${encodeURIComponent(targetLang)}`);
      if (!res.ok) {
        translatedChunks.push(chunk);
        continue;
      }
      const data = await res.json();
      translatedChunks.push(data.translated || chunk);
    } catch {
      translatedChunks.push(chunk);
    }
  }
  return translatedChunks.join(' ');
}

export function validateYouTubeId(id = '') {
  return /^[\w-]{11}$/.test(id);
}

export function getYouTubeEmbedUrl(id) {
  return validateYouTubeId(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
}
