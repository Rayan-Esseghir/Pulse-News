/**
 * public/js/i18n.js — Lightweight AR / FR / EN Dictionary & Relative Time Formatter
 */
const DICT = {
  en: {
    today: "Today's Feed",
    trends: 'Trends & Radar',
    social: 'Social Pulse',
    topics: '16 Topics',
    saved: 'Bookmarks',
    settings: 'Control Center',
    refresh: 'Refresh',
    caughtUp: "You're all caught up",
  },
  fr: {
    today: "Fil du jour",
    trends: 'Tendances & Radar',
    social: 'Pouls Social',
    topics: '16 Thèmes',
    saved: 'Favoris',
    settings: 'Paramètres',
    refresh: 'Actualiser',
    caughtUp: 'Vous êtes à jour',
  },
  ar: {
    today: 'أخبار اليوم',
    trends: 'الترند والرادار',
    social: 'نبض الشبكات',
    topics: '16 موضوعاً',
    saved: 'المحفوظات',
    settings: 'الإعدادات',
    refresh: 'تحديث',
    caughtUp: 'لقد قرأت كل الأخبار',
  },
};

export function t(key, lang = 'en') {
  return DICT[lang]?.[key] ?? DICT.en[key] ?? key;
}

export function formatRelativeTime(ts, lang = 'en') {
  if (!ts) return '';
  const diffSec = Math.round((ts - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
  return rtf.format(Math.round(diffSec / 86400), 'day');
}
