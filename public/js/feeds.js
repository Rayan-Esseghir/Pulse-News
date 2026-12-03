/**
 * js/feeds.js — Master Catalog of 85+ Verified Sources Across 16 Topics
 * Algeria pinned first. France removed from featured countries/default sources.
 */

export const TIER_1_KEYWORDS = [
  'bbc', 'al jazeera', 'sky news', 'reuters', 'nasa', 'nature', 'openai', 'deepmind',
  'ennahar', 'echorouk', 'tsa', 'aps', 'el khabar', 'france 24', 'associated press',
];

export const TIER_3_PLATFORMS = new Set(['reddit', 'bluesky', 'mastodon', 'telegram', 'instagram', 'x', 'youtube']);

export function getSourceSignalTier(sourceOrName = '', platform = 'news') {
  if (typeof sourceOrName === 'object' && sourceOrName !== null) {
    if (sourceOrName.signalTier) return sourceOrName.signalTier;
    platform = sourceOrName.platform || 'news';
    sourceOrName = sourceOrName.name || '';
  }
  const lower = String(sourceOrName).toLowerCase();
  if (TIER_1_KEYWORDS.some((k) => lower.includes(k))) return 1;
  if (TIER_3_PLATFORMS.has(String(platform).toLowerCase())) return 3;
  return 2;
}

export const TOPICS = [
  { id: 'important', label: '⭐ Important', color: '#eab308' },
  { id: 'algeria', label: '🇩🇿 Algeria', color: '#16a34a' },
  { id: 'world', label: '🌍 World & Geopolitics', color: '#2563eb' },
  { id: 'ai', label: '🤖 AI & ML', color: '#8b5cf6' },
  { id: 'tech', label: '💻 Tech & Gadgets', color: '#0ea5e9' },
  { id: 'dev', label: '⚡ Dev & Startups', color: '#f59e0b' },
  { id: 'cyber', label: '🔐 Cybersecurity', color: '#ef4444' },
  { id: 'finance', label: '📈 Economy & Crypto', color: '#10b981' },
  { id: 'sports', label: '⚽ Sports & Football', color: '#22c55e' },
  { id: 'science', label: '🔬 Science & Space', color: '#6366f1' },
  { id: 'gaming', label: '🎮 Gaming & Esports', color: '#ec4899' },
  { id: 'entertainment', label: '🎬 Cinema & Anime', color: '#f97316' },
  { id: 'design', label: '🎨 Design & Photo', color: '#14b8a6' },
  { id: 'auto', label: '🚗 Cars & EVs', color: '#64748b' },
  { id: 'cars', label: '🏎️ Cars & Motorsport', color: '#dc2626' },
  { id: 'history', label: '🏛️ History & Archaeology', color: '#d97706' },
  { id: 'ideas', label: '💡 Deep Ideas & Books', color: '#7c3aed' },
  { id: 'curiosities', label: '🧭 Wonders & Curiosities', color: '#0d9488' },
  { id: 'health', label: '🩺 Health & Mind', color: '#06b6d4' },
  { id: 'climate', label: '🌿 Climate & Energy', color: '#84cc16' },
  { id: 'social', label: '🔥 Social & Video', color: '#a855f7' },
];

export const DEFAULT_SOURCES = [
  // 1. Algeria (Pinned First)
  { id: 'dz-ennahar', name: 'Ennahar Online', url: 'https://www.ennaharonline.com/feed/', topic: 'algeria', region: 'DZ', lang: 'ar', type: 'news', enabled: true },
  { id: 'dz-echorouk', name: 'Echorouk Online', url: 'https://www.echoroukonline.com/feed/', topic: 'algeria', region: 'DZ', lang: 'ar', type: 'news', enabled: true },
  { id: 'dz-tsa', name: 'TSA Algérie', url: 'https://www.tsa-algerie.com/feed/', topic: 'algeria', region: 'DZ', lang: 'fr', type: 'news', enabled: true },
  { id: 'dz-algerie360', name: 'Algérie 360', url: 'https://www.algerie360.com/feed/', topic: 'algeria', region: 'DZ', lang: 'fr', type: 'news', enabled: true },
  { id: 'dz-dia', name: 'DIA Algérie', url: 'https://dia-algerie.com/feed/', topic: 'algeria', region: 'DZ', lang: 'fr', type: 'news', enabled: true },
  { id: 'dz-aps', name: 'APS Algérie', url: 'https://www.aps.dz/algerie?format=feed&type=rss', topic: 'algeria', region: 'DZ', lang: 'fr', type: 'news', enabled: true },
  { id: 'dz-dzfoot', name: 'DZFoot', url: 'https://www.dzfoot.com/feed', topic: 'algeria', region: 'DZ', lang: 'fr', type: 'news', enabled: true },
  { id: 'dz-competition', name: 'Compétition DZ', url: 'https://www.competition.dz/feed/', topic: 'algeria', region: 'DZ', lang: 'fr', type: 'news', enabled: true },
  { id: 'dz-gnews-ar', name: 'Google News Algeria AR', url: 'https://news.google.com/rss/search?q=%D8%A7%D9%84%D8%AC%D8%B2%D8%A7%D8%A6%D8%B1&hl=ar&gl=DZ&ceid=DZ:ar', topic: 'algeria', region: 'DZ', lang: 'ar', type: 'news', enabled: true },
  { id: 'dz-gnews-fr', name: 'Google News Algeria FR', url: 'https://news.google.com/rss/search?q=Alg%C3%A9rie&hl=fr&gl=DZ&ceid=DZ:fr', topic: 'algeria', region: 'DZ', lang: 'fr', type: 'news', enabled: true },

  // 2. World & Geopolitics
  { id: 'w-bbc-world', name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', topic: 'world', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'w-bbc-ar', name: 'BBC عربي', url: 'https://feeds.bbci.co.uk/arabic/rss.xml', topic: 'world', region: 'MENA', lang: 'ar', type: 'news', enabled: true },
  { id: 'w-aj-ar', name: 'Al Jazeera AR', url: 'https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f3ef/73d0e1b4-532f-45ef-b135-bfdff8b8cab9', topic: 'world', region: 'MENA', lang: 'ar', type: 'news', enabled: true },
  { id: 'w-aj-en', name: 'Al Jazeera EN', url: 'https://www.aljazeera.com/xml/rss/all.xml', topic: 'world', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'w-sky-ar', name: 'Sky News عربية', url: 'https://www.skynewsarabia.com/rss.xml', topic: 'world', region: 'MENA', lang: 'ar', type: 'news', enabled: true },
  { id: 'w-guardian', name: 'The Guardian World', url: 'https://www.theguardian.com/world/rss', topic: 'world', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'w-npr', name: 'NPR News', url: 'https://feeds.npr.org/1001/rss.xml', topic: 'world', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'w-reuters', name: 'Reuters (GNews)', url: 'https://news.google.com/rss/search?q=site:reuters.com&hl=en&gl=US&ceid=US:en', topic: 'world', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'w-economist', name: 'The Economist', url: 'https://www.economist.com/international/rss.xml', topic: 'world', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'w-newarab', name: 'The New Arab', url: 'https://www.newarab.com/rss', topic: 'world', region: 'MENA', lang: 'en', type: 'news', enabled: true },
  { id: 'w-dohanews', name: 'Doha News', url: 'https://dohanews.co/feed/', topic: 'world', region: 'MENA', lang: 'en', type: 'news', enabled: true },
  { id: 'w-almasry', name: 'Al-Masry Al-Youm', url: 'https://www.almasryalyoum.com/rss/rssfeeds', topic: 'world', region: 'MENA', lang: 'ar', type: 'news', enabled: true },

  // 3. AI & Machine Learning
  { id: 'ai-openai', name: 'OpenAI News', url: 'https://openai.com/news/rss.xml', topic: 'ai', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'ai-deepmind', name: 'Google DeepMind', url: 'https://deepmind.google/blog/rss.xml', topic: 'ai', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'ai-hf', name: 'Hugging Face Blog', url: 'https://huggingface.co/blog/feed.xml', topic: 'ai', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'ai-mit', name: 'MIT News AI', url: 'https://news.mit.edu/rss/topic/artificial-intelligence2', topic: 'ai', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'ai-nvidia', name: 'NVIDIA Blog', url: 'https://blogs.nvidia.com/feed/', topic: 'ai', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'ai-simon', name: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/', topic: 'ai', region: 'GLOBAL', lang: 'en', type: 'dev', enabled: true },
  { id: 'ai-sciencedaily', name: 'ScienceDaily AI', url: 'https://www.sciencedaily.com/rss/computers_math/artificial_intelligence.xml', topic: 'ai', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'ai-tc', name: 'TechCrunch AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', topic: 'ai', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'ai-verge', name: 'The Verge AI', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', topic: 'ai', region: 'US', lang: 'en', type: 'news', enabled: true },

  // 4. Tech & Gadgets
  { id: 't-tc', name: 'TechCrunch', url: 'https://techcrunch.com/feed/', topic: 'tech', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 't-verge', name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', topic: 'tech', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 't-wired', name: 'Wired', url: 'https://www.wired.com/feed/rss', topic: 'tech', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 't-ars', name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index', topic: 'tech', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 't-bbc', name: 'BBC Technology', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', topic: 'tech', region: 'UK', lang: 'en', type: 'news', enabled: true },
  { id: 't-engadget', name: 'Engadget', url: 'https://www.engadget.com/rss.xml', topic: 'tech', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 't-techradar', name: 'TechRadar', url: 'https://www.techradar.com/rss', topic: 'tech', region: 'UK', lang: 'en', type: 'news', enabled: true },
  { id: 't-9to5mac', name: '9to5Mac', url: 'https://9to5mac.com/feed/', topic: 'tech', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 't-digitaltrends', name: 'Digital Trends', url: 'https://www.digitaltrends.com/feed/', topic: 'tech', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 't-gizmodo', name: 'Gizmodo', url: 'https://gizmodo.com/rss', topic: 'tech', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 't-lifehacker', name: 'Lifehacker', url: 'https://lifehacker.com/feed/rss', topic: 'tech', region: 'US', lang: 'en', type: 'news', enabled: true },

  // 5. Dev, Code & Startups
  { id: 'd-lobsters', name: 'Lobste.rs', url: 'https://lobste.rs/rss', topic: 'dev', region: 'GLOBAL', lang: 'en', type: 'dev', enabled: true },
  { id: 'd-smashing', name: 'Smashing Magazine', url: 'https://www.smashingmagazine.com/feed/', topic: 'dev', region: 'EUROPE', lang: 'en', type: 'dev', enabled: true },
  { id: 'd-fowler', name: 'Martin Fowler', url: 'https://martinfowler.com/feed.atom', topic: 'dev', region: 'GLOBAL', lang: 'en', type: 'dev', enabled: true },
  { id: 'd-aws', name: 'AWS Blog', url: 'https://aws.amazon.com/blogs/aws/feed/', topic: 'dev', region: 'US', lang: 'en', type: 'dev', enabled: true },
  { id: 'd-hackernoon', name: 'Hacker Noon', url: 'https://hackernoon.com/feed', topic: 'dev', region: 'GLOBAL', lang: 'en', type: 'dev', enabled: true },
  { id: 'd-fastco', name: 'Fast Company', url: 'https://www.fastcompany.com/latest/rss', topic: 'dev', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'd-entrepreneur', name: 'Entrepreneur', url: 'https://www.entrepreneur.com/latest.rss', topic: 'dev', region: 'US', lang: 'en', type: 'news', enabled: true },

  // 6. Cybersecurity
  { id: 'c-thn', name: 'The Hacker News', url: 'https://feeds.feedburner.com/TheHackersNews', topic: 'cyber', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'c-bleeping', name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/feed/', topic: 'cyber', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'c-krebs', name: 'Krebs on Security', url: 'https://krebsonsecurity.com/feed/', topic: 'cyber', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'c-darkreading', name: 'Dark Reading', url: 'https://www.darkreading.com/rss.xml', topic: 'cyber', region: 'US', lang: 'en', type: 'news', enabled: true },

  // 7. Economy, Markets & Crypto
  { id: 'f-wsj', name: 'WSJ Markets', url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain', topic: 'finance', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'f-marketwatch', name: 'MarketWatch', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories', topic: 'finance', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'f-bi', name: 'Business Insider', url: 'https://markets.businessinsider.com/rss/news', topic: 'finance', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'f-nyt', name: 'NYT Business', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml', topic: 'finance', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'f-bloomberg', name: 'Bloomberg (GNews)', url: 'https://news.google.com/rss/search?q=site:bloomberg.com&hl=en&gl=US&ceid=US:en', topic: 'finance', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'f-coindesk', name: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', topic: 'finance', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'f-cointelegraph', name: 'Cointelegraph', url: 'https://cointelegraph.com/rss', topic: 'finance', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },

  // 8. Sports & Football
  { id: 'sp-bbc', name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml', topic: 'sports', region: 'UK', lang: 'en', type: 'news', enabled: true },
  { id: 'sp-sky', name: 'Sky Sports', url: 'https://www.skysports.com/rss/12040', topic: 'sports', region: 'UK', lang: 'en', type: 'news', enabled: true },
  { id: 'sp-espn', name: 'ESPN Top News', url: 'https://www.espn.com/espn/rss/news', topic: 'sports', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'sp-caf', name: 'Algeria & CAF Football', url: 'https://news.google.com/rss/search?q=Algeria+football+OR+CAF&hl=en&gl=DZ&ceid=DZ:en', topic: 'sports', region: 'DZ', lang: 'en', type: 'news', enabled: true },

  // 9. Science & Space
  { id: 'sc-nasa', name: 'NASA Breaking News', url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss', topic: 'science', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'sc-nature', name: 'Nature', url: 'https://www.nature.com/nature.rss', topic: 'science', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'sc-sciam', name: 'Scientific American', url: 'http://rss.sciam.com/ScientificAmerican-Global', topic: 'science', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'sc-space', name: 'Space.com', url: 'https://www.space.com/feeds/all', topic: 'science', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'sc-phys', name: 'Phys.org', url: 'https://phys.org/rss-feed/', topic: 'science', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },

  // 10. Gaming & Esports
  { id: 'g-pcgamer', name: 'PC Gamer', url: 'https://www.pcgamer.com/rss/', topic: 'gaming', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'g-eurogamer', name: 'Eurogamer', url: 'https://www.eurogamer.net/feed', topic: 'gaming', region: 'UK', lang: 'en', type: 'news', enabled: true },
  { id: 'g-kotaku', name: 'Kotaku', url: 'https://kotaku.com/rss', topic: 'gaming', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'g-polygon', name: 'Polygon', url: 'https://www.polygon.com/rss/index.xml', topic: 'gaming', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'g-rps', name: 'Rock Paper Shotgun', url: 'https://www.rockpapershotgun.com/feed', topic: 'gaming', region: 'UK', lang: 'en', type: 'news', enabled: true },
  { id: 'g-ign', name: 'IGN', url: 'https://feeds.feedburner.com/ign/all', topic: 'gaming', region: 'US', lang: 'en', type: 'news', enabled: true },

  // 11. Cinema, Anime & Culture
  { id: 'e-variety', name: 'Variety', url: 'https://variety.com/feed/', topic: 'entertainment', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'e-thr', name: 'Hollywood Reporter', url: 'https://www.hollywoodreporter.com/feed/', topic: 'entertainment', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'e-indiewire', name: 'IndieWire', url: 'https://www.indiewire.com/feed/', topic: 'entertainment', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'e-ann', name: 'Anime News Network', url: 'https://www.animenewsnetwork.com/all/rss.xml', topic: 'entertainment', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },

  // 12. Design, Architecture & Photography
  { id: 'ds-dezeen', name: 'Dezeen', url: 'https://www.dezeen.com/feed/', topic: 'design', region: 'UK', lang: 'en', type: 'visual', enabled: true },
  { id: 'ds-colossal', name: 'Colossal', url: 'https://www.thisiscolossal.com/feed/', topic: 'design', region: 'GLOBAL', lang: 'en', type: 'visual', enabled: true },
  { id: 'ds-designboom', name: 'Designboom', url: 'https://www.designboom.com/feed/', topic: 'design', region: 'EUROPE', lang: 'en', type: 'visual', enabled: true },
  { id: 'ds-petapixel', name: 'PetaPixel', url: 'https://petapixel.com/feed/', topic: 'design', region: 'US', lang: 'en', type: 'visual', enabled: true },
  { id: 'ds-abduzeedo', name: 'Abduzeedo', url: 'https://abduzeedo.com/rss.xml', topic: 'design', region: 'GLOBAL', lang: 'en', type: 'visual', enabled: true },

  // 13. Cars, Mobility & EVs
  { id: 'au-electrek', name: 'Electrek', url: 'https://electrek.co/feed/', topic: 'auto', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'au-motor1', name: 'Motor1', url: 'https://www.motor1.com/rss/news/all/', topic: 'auto', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'au-jalopnik', name: 'Jalopnik', url: 'https://jalopnik.com/rss', topic: 'auto', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'au-insideevs', name: 'InsideEVs', url: 'https://insideevs.com/rss/news/all/', topic: 'auto', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },

  // 14. Health & Mind
  { id: 'h-harvard', name: 'Harvard Health', url: 'https://www.health.harvard.edu/blog/feed', topic: 'health', region: 'US', lang: 'en', type: 'news', enabled: true },
  { id: 'h-psychtoday', name: 'Psychology Today', url: 'https://www.psychologytoday.com/intl/front/feed', topic: 'health', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'h-sciencedaily', name: 'ScienceDaily Health', url: 'https://www.sciencedaily.com/rss/health_medicine.xml', topic: 'health', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },

  // 15. Climate & Energy
  { id: 'cl-carbonbrief', name: 'Carbon Brief', url: 'https://www.carbonbrief.org/feed', topic: 'climate', region: 'UK', lang: 'en', type: 'news', enabled: true },
  { id: 'cl-cleantechnica', name: 'CleanTechnica', url: 'https://cleantechnica.com/feed/', topic: 'climate', region: 'GLOBAL', lang: 'en', type: 'news', enabled: true },
  { id: 'cl-insideclimate', name: 'Inside Climate News', url: 'https://insideclimatenews.org/feed/', topic: 'climate', region: 'US', lang: 'en', type: 'news', enabled: true },

  // 16. Social Pulse & Video (YouTube + X/IG Resilient Feeds)
  { id: 'yt-ted', name: 'TED Talks', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCAuUUnT6oDeKwE6v1NGQxug', topic: 'social', region: 'GLOBAL', lang: 'en', type: 'video', platform: 'youtube', enabled: true },
  { id: 'yt-aj', name: 'Al Jazeera (YT)', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCfiwzLy-8yKzIbsmZTzxDgw', topic: 'social', region: 'MENA', lang: 'ar', type: 'video', platform: 'youtube', enabled: true },
  { id: 'yt-bbc', name: 'BBC News (YT)', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC16niRr50-MSBwiO3YDb3RA', topic: 'social', region: 'UK', lang: 'en', type: 'video', platform: 'youtube', enabled: true },
  { id: 'yt-veritasium', name: 'Veritasium', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCHnyfMqiRRG1u-2MsSQLbXA', topic: 'social', region: 'GLOBAL', lang: 'en', type: 'video', platform: 'youtube', enabled: true },
  { id: 'yt-mkbhd', name: 'MKBHD', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCBJycsmduvYEL83R_U4JriQ', topic: 'social', region: 'US', lang: 'en', type: 'video', platform: 'youtube', enabled: true },
  { id: 'x-viral', name: 'X Viral Discussions', url: 'https://news.google.com/rss/search?q=site:x.com+OR+%22trending+on+X%22&hl=en&gl=US&ceid=US:en', topic: 'social', region: 'GLOBAL', lang: 'en', type: 'social', platform: 'x', enabled: true },
  { id: 'ig-viral', name: 'Instagram Creators', url: 'https://news.google.com/rss/search?q=site:instagram.com+OR+%22on+Instagram%22&hl=en&gl=US&ceid=US:en', topic: 'social', region: 'GLOBAL', lang: 'en', type: 'social', platform: 'instagram', enabled: true },

  // 17. Cars, EVs & Motorsport
  { id: 'cars-cd', name: 'Car and Driver', url: 'https://www.caranddriver.com/rss/all.xml/', topic: 'cars', region: 'US', lang: 'en', type: 'news', signalTier: 2, enabled: true },
  { id: 'cars-motor1', name: 'Motor1 News', url: 'https://www.motor1.com/rss/news/all/', topic: 'cars', region: 'GLOBAL', lang: 'en', type: 'news', signalTier: 2, enabled: true },
  { id: 'cars-autocar', name: 'Autocar UK', url: 'https://www.autocar.co.uk/rss', topic: 'cars', region: 'UK', lang: 'en', type: 'news', signalTier: 2, enabled: true },
  { id: 'cars-autoblog', name: 'Autoblog', url: 'https://www.autoblog.com/rss.xml', topic: 'cars', region: 'US', lang: 'en', type: 'news', signalTier: 2, enabled: true },
  { id: 'cars-electrek', name: 'Electrek', url: 'https://electrek.co/feed/', topic: 'cars', region: 'US', lang: 'en', type: 'news', signalTier: 2, enabled: true },
  { id: 'cars-f1-gn', name: 'Formula 1 & Motorsport', url: 'https://news.google.com/rss/search?q=Formula+1+OR+new+car+reveal+when:2d&hl=en&gl=US&ceid=US:en', topic: 'cars', region: 'GLOBAL', lang: 'en', type: 'news', signalTier: 2, enabled: true },

  // 18. History & Archaeology
  { id: 'hist-smithsonian', name: 'Smithsonian History', url: 'https://www.smithsonianmag.com/rss/history/', topic: 'history', region: 'US', lang: 'en', type: 'news', signalTier: 1, enabled: true },
  { id: 'hist-livescience', name: 'Live Science Archaeology', url: 'https://www.livescience.com/feeds/all', topic: 'history', region: 'GLOBAL', lang: 'en', type: 'news', signalTier: 1, enabled: true },
  { id: 'hist-arch-gn', name: 'Archaeology Discoveries', url: 'https://news.google.com/rss/search?q=archaeology+discovery+OR+ancient+history+when:3d&hl=en&gl=US&ceid=US:en', topic: 'history', region: 'GLOBAL', lang: 'en', type: 'news', signalTier: 2, enabled: true },

  // 19. Deep Ideas, Philosophy & Books
  { id: 'ideas-aeon', name: 'Aeon Magazine', url: 'https://aeon.co/feed.rss', topic: 'ideas', region: 'GLOBAL', lang: 'en', type: 'news', signalTier: 1, enabled: true },
  { id: 'ideas-openculture', name: 'Open Culture', url: 'https://www.openculture.com/feed', topic: 'ideas', region: 'GLOBAL', lang: 'en', type: 'news', signalTier: 2, enabled: true },

  // 20. Wonders, Travel & Curiosities
  { id: 'cur-atlas', name: 'Atlas Obscura', url: 'https://www.atlasobscura.com/feeds/latest', topic: 'curiosities', region: 'GLOBAL', lang: 'en', type: 'news', signalTier: 2, enabled: true },
  { id: 'cur-smithsonian', name: 'Smithsonian Latest', url: 'https://www.smithsonianmag.com/rss/latest_articles/', topic: 'curiosities', region: 'US', lang: 'en', type: 'news', signalTier: 1, enabled: true },

  // 21. Astronomy, Physics & Deep Science (Expanded)
  { id: 'sci-universetoday', name: 'Universe Today', url: 'https://www.universetoday.com/feed/', topic: 'science', region: 'GLOBAL', lang: 'en', type: 'news', signalTier: 1, enabled: true },
  { id: 'sci-nasa-breaking', name: 'NASA Breaking News', url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss', topic: 'science', region: 'US', lang: 'en', type: 'news', signalTier: 1, enabled: true },
  { id: 'sci-sciencedaily-phys', name: 'ScienceDaily Physics', url: 'https://www.sciencedaily.com/rss/matter_energy/physics.xml', topic: 'science', region: 'GLOBAL', lang: 'en', type: 'news', signalTier: 1, enabled: true },
];
