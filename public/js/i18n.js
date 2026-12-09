/**
 * public/js/i18n.js — Lightweight AR / FR / EN Dictionary & Relative Time Formatter
 */
const DICT = {
  en: {
    today: "Today's Edition",
    trends: 'Trends',
    social: 'Social',
    topics: 'Topics',
    saved: 'Saved',
    settings: 'Settings',
    refresh: 'Refresh',
    caughtUp: "You're all caught up",
  },
  fr: {
    today: "Édition du jour",
    trends: 'Tendances',
    social: 'Social',
    topics: 'Thèmes',
    saved: 'Enregistrés',
    settings: 'Paramètres',
    refresh: 'Actualiser',
    caughtUp: 'Vous êtes à jour',
  },
  ar: {
    today: 'عدد اليوم',
    trends: 'الرائج',
    social: 'الشبكات',
    topics: 'المواضيع',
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
