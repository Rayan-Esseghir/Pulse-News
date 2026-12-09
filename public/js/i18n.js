/**
 * public/js/i18n.js — Compact AR / FR / EN Dictionary & Intl Date/Time Formatters
 */
const DICT = {
  en: {
    frontPage: 'Front Page',
    algeria: 'Algeria',
    world: 'World',
    tech: 'Tech',
    ai: 'AI',
    business: 'Business',
    sports: 'Sports',
    science: 'Science',
    video: 'Video',
    saved: 'Saved',
    more: 'More',
    trends: 'Trends',
    social: 'Social',
    settings: 'Sources & Rules',
    refresh: 'Refresh',
    updating: 'Updating',
    updatedJustNow: 'Updated just now',
    morningEdition: 'Morning Edition',
    expand: 'Expand',
    collapse: 'Collapse',
    hideReadOn: 'Hide read: On',
    hideReadOff: 'Hide read: Off',
    cleanFeedOn: 'Clean Feed: On',
    cleanFeedOff: 'Clean Feed: Off',
    back: 'Back',
    save: 'Save',
    savedLabel: 'Saved',
    openOriginal: 'Open original',
    noStories: 'No stories match your current filters.',
    newSinceVisit: 'New since your last visit',
    clearFilters: 'Clear filters',
    saveView: 'Save current filters as view',
    savedArticles: 'Saved Articles',
    exportSavedJson: 'Export Saved JSON',
    caughtUp: "You're all caught up",
  },
  fr: {
    frontPage: 'À la une',
    algeria: 'Algérie',
    world: 'Monde',
    tech: 'Tech',
    ai: 'IA',
    business: 'Économie',
    sports: 'Sport',
    science: 'Science',
    video: 'Vidéo',
    saved: 'Enregistrés',
    more: 'Plus',
    trends: 'Tendances',
    social: 'Social',
    settings: 'Sources et règles',
    refresh: 'Actualiser',
    updating: 'Mise à jour',
    updatedJustNow: 'Mis à jour à l’instant',
    morningEdition: 'Édition du matin',
    expand: 'Déplier',
    collapse: 'Replier',
    hideReadOn: 'Masquer lus : Oui',
    hideReadOff: 'Masquer lus : Non',
    cleanFeedOn: 'Flux propre : Oui',
    cleanFeedOff: 'Flux propre : Non',
    back: 'Retour',
    save: 'Enregistrer',
    savedLabel: 'Enregistré',
    openOriginal: 'Ouvrir l’original',
    noStories: 'Aucun article ne correspond à vos filtres.',
    newSinceVisit: 'Nouveau depuis votre dernière visite',
    clearFilters: 'Effacer les filtres',
    saveView: 'Enregistrer ces filtres en vue',
    savedArticles: 'Articles enregistrés',
    exportSavedJson: 'Exporter JSON',
    caughtUp: 'Vous êtes à jour',
  },
  ar: {
    frontPage: 'الصفحة الأولى',
    algeria: 'الجزائر',
    world: 'العالم',
    tech: 'تكنولوجيا',
    ai: 'ذكاء اصطناعي',
    business: 'أعمال',
    sports: 'رياضة',
    science: 'علوم',
    video: 'فيديو',
    saved: 'المحفوظات',
    more: 'المزيد',
    trends: 'الرائج',
    social: 'الشبكات',
    settings: 'المصادر والقواعد',
    refresh: 'تحديث',
    updating: 'جاري التحديث',
    updatedJustNow: 'تم التحديث الآن',
    morningEdition: 'الطبعة الصباحية',
    expand: 'توسيع',
    collapse: 'طي',
    hideReadOn: 'إخفاء المقروء: مفعّل',
    hideReadOff: 'إخفاء المقروء: معطّل',
    cleanFeedOn: 'تصفية الضجيج: مفعّل',
    cleanFeedOff: 'تصفية الضجيج: معطّل',
    back: 'رجوع',
    save: 'حفظ',
    savedLabel: 'محفوظ',
    openOriginal: 'فتح المصدر',
    noStories: 'لا توجد أخبار تطابق عوامل التصفية الحالية.',
    newSinceVisit: 'جديد منذ زيارتك الأخيرة',
    clearFilters: 'مسح الفلاتر',
    saveView: 'حفظ الفلاتر كعرض',
    savedArticles: 'المقالات المحفوظة',
    exportSavedJson: 'تصدير JSON',
    caughtUp: 'لقد قرأت كل الأخبار',
  },
};

export function getUiLang(lang) {
  return lang === 'ar' || lang === 'fr' ? lang : 'en';
}

export function t(key, lang = 'en') {
  const l = getUiLang(lang);
  return DICT[l]?.[key] ?? DICT.en[key] ?? key;
}

export function formatRelativeTime(ts, lang = 'en') {
  if (!ts) return '';
  const l = getUiLang(lang);
  const diffSec = Math.round((ts - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(l, { numeric: 'auto' });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
  return rtf.format(Math.round(diffSec / 86400), 'day');
}

export function formatDateTime(ts, lang = 'en', options = { dateStyle: 'medium', timeStyle: 'short' }) {
  if (!ts) return '';
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-FR' : undefined;
  return new Intl.DateTimeFormat(locale, options).format(new Date(ts));
}
