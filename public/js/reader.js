/**
 * js/reader.js — Full-Article Reader Modal, YouTube Embed & Chunked Translation
 */

export async function fetchFullArticle(url) {
  const res = await fetch(`/api/read?url=${encodeURIComponent(url)}`);
  if (!res.ok) throw new Error('Reader extraction failed');
  return res.json();
}

export async function translateTextApi(text, targetLang) {
  if (!text || targetLang === 'off') return text;
  const CHUNK_SIZE = 1000;
  const chunks = [];
  for (let i = 0; i < text.length; i += CHUNK_SIZE) {
    chunks.push(text.slice(i, i + CHUNK_SIZE));
  }
  const translatedChunks = await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const res = await fetch(`/api/translate?text=${encodeURIComponent(chunk)}&tl=${encodeURIComponent(targetLang)}`);
        if (!res.ok) return chunk;
        const data = await res.json();
        return data.translated || chunk;
      } catch {
        return chunk;
      }
    }),
  );
  return translatedChunks.join(' ');
}

export function validateYouTubeId(id = '') {
  return /^[\w-]{11}$/.test(id);
}

export function getYouTubeEmbedUrl(id) {
  return validateYouTubeId(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
}
