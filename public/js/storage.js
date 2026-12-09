/**
 * js/storage.js — Syncs user profile with /api/state (server data/user-profile.json) + localStorage fallback
 */

const LOCAL_KEY = 'pulse_v4_profile';

const DEFAULT_PROFILE = {
  bookmarks: [],
  readHistory: [],
  mutedWords: [],
  mutedSources: [],
  watchlist: ['Algeria', 'AI', 'GPT', 'Cybersecurity', 'Champions League'],
  savedViews: [],
  settings: {
    theme: 'auto',
    layout: 'frontpage',
    fontPair: 'serif',
    fontSize: 'md',
    showThumbnails: true,
    autoRtl: true,
    translateTarget: 'off',
    autoRefreshMins: 15,
    hideRead: false,
  },
  lastVisitAt: null,
};

let profileCache = null;

export async function loadProfile() {
  let localData = null;
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) localData = JSON.parse(raw);
  } catch { /* ignore */ }

  try {
    const res = await fetch('/api/state');
    if (res.ok) {
      const serverData = await res.json();
      const localTs = localData?.updatedAt || 0;
      const serverTs = serverData?.updatedAt || 0;
      if (localData && localTs > serverTs) {
        profileCache = { ...DEFAULT_PROFILE, ...localData, settings: { ...DEFAULT_PROFILE.settings, ...(localData.settings || {}) } };
        saveProfile(profileCache);
        return profileCache;
      }
      profileCache = { ...DEFAULT_PROFILE, ...serverData, settings: { ...DEFAULT_PROFILE.settings, ...(serverData.settings || {}) } };
      localStorage.setItem(LOCAL_KEY, JSON.stringify(profileCache));
      return profileCache;
    }
  } catch {
    // Fallback to localStorage
  }

  profileCache = localData
    ? { ...DEFAULT_PROFILE, ...localData, settings: { ...DEFAULT_PROFILE.settings, ...(localData.settings || {}) } }
    : { ...DEFAULT_PROFILE };
  return profileCache;
}

export function getProfile() {
  return profileCache || DEFAULT_PROFILE;
}

export async function saveProfile(nextProfile) {
  profileCache = nextProfile;
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(profileCache));
  } catch {}
  try {
    await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profileCache),
    });
  } catch {}
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportOpml(sources) {
  const outlines = sources
    .map((s) => `    <outline text="${escapeXml(s.name)}" title="${escapeXml(s.name)}" type="rss" xmlUrl="${escapeXml(s.url)}" category="${escapeXml(s.topic || 'general')}" />`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>Pulse Subscriptions</title></head>\n  <body>\n${outlines}\n  </body>\n</opml>`;
}

export function parseOpml(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  return Array.from(doc.querySelectorAll('outline[xmlUrl]')).map((el, i) => ({
    id: `opml-${Date.now()}-${i}`,
    name: el.getAttribute('title') || el.getAttribute('text') || 'Imported Feed',
    url: el.getAttribute('xmlUrl'),
    topic: el.getAttribute('category') || 'world',
    region: 'GLOBAL',
    lang: 'en',
    type: 'news',
    enabled: true,
  }));
}
