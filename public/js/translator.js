/**
 * js/translator.js
 * Client-Side Live Translation Engine with Cache, Rate-Limited Queue & Fallback
 */

import { storage } from './storage.js';

const cache = storage.getTranslationCache();
const queue = [];
let activeCount = 0;
const MAX_CONCURRENT = 3;

function hashText(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h).toString(36);
}

function enqueue(task) {
  return new Promise((resolve, reject) => {
    queue.push({ task, resolve, reject });
    processQueue();
  });
}

function processQueue() {
  if (activeCount >= MAX_CONCURRENT || queue.length === 0) return;
  const { task, resolve, reject } = queue.shift();
  activeCount += 1;

  task()
    .then(resolve)
    .catch(reject)
    .finally(() => {
      activeCount -= 1;
      setTimeout(processQueue, 150);
    });
}

async function translateGoogle(text, targetLang) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Google Translate failed');
  const data = await res.json();
  if (!Array.isArray(data?.[0])) throw new Error('Invalid Google Translate response');
  return data[0].map((seg) => seg[0]).join('');
}

async function translateMyMemory(text, targetLang) {
  const chunk = text.slice(0, 420);
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    chunk
  )}&langpair=en|${encodeURIComponent(targetLang)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('MyMemory failed');
  const data = await res.json();
  const translated = data?.responseData?.translatedText;
  if (!translated) throw new Error('Empty MyMemory response');
  return translated;
}

export async function translateText(text, targetLang) {
  if (!text || !targetLang || targetLang === 'original') return text;
  const key = `${hashText(text)}_${targetLang}`;
  if (cache[key]) return cache[key];

  return enqueue(async () => {
    if (cache[key]) return cache[key];
    let result = text;
    try {
      result = await translateGoogle(text, targetLang);
    } catch {
      try {
        result = await translateMyMemory(text, targetLang);
      } catch {
        return text;
      }
    }
    cache[key] = result;
    storage.setTranslationCache(cache);
    return result;
  });
}

export function createVisibleTranslator(getTargetLang, onTranslateCard) {
  const observer = new IntersectionObserver(
    (entries) => {
      const targetLang = getTargetLang();
      if (targetLang === 'original') return;

      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const card = entry.target;
          observer.unobserve(card);
          onTranslateCard(card, targetLang);
        }
      });
    },
    { rootMargin: '120px' }
  );
  return observer;
}
