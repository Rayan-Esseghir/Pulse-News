# Pulse V4+ — Personal News, Social Pulse & Live Trends Intelligence

> **Live Website:** [https://pulse-news-y0w3.onrender.com](https://pulse-news-y0w3.onrender.com)

A zero-dependency, Algeria-first personal news, social pulse, and live trends intelligence hub built with **Vanilla ES6+ JavaScript**, **CSS3**, **HTML5**, and a lightweight **Node.js (>= 18)** backend using only built-in modules.

> **Privacy Note:** `data/` is gitignored, so your personal bookmarks, watchlist, and reading history are never committed or shared when deploying. Fresh cloud containers initialize an empty `data/` directory automatically.

## Key Features

- **20+ Curated Topics**: Algeria (pinned first), World, AI & ML, Tech, Dev, Cybersecurity, Economy & Crypto, Sports, Science/Astronomy/Physics, Cars & Motorsport, History & Archaeology, Deep Ideas & Books, Wonders & Curiosities, Gaming, Cinema, Health, Climate, and Social Pulse.
- **Signal-to-Noise Engine**: Automatic meme, clickbait, and low-effort social detector (`public/js/noiseFilter.js`) across **AR / EN / FR**, `⭐ Important` category, Source Signal Tiers (Tier 1–3), and a transparent **Hidden Noisy Items** review drawer.
- **Smart Pulse Ranking**: Tokenized **BM25F** relevance + **Hacker News gravity time-decay** + **Maximal Marginal Relevance (MMR)** diversity interleaving (`public/js/ranker.js`) with a live `ⓘ` score breakdown.
- **Custom IF → THEN Rules & 1-Click Filter Reset**: Build custom rules to hide, promote, or badge stories, plus a sticky **Active Filters Bar** with **`🧹 Remove All Filters`**.
- **Multi-Language & Auto-RTL**: Full support for **Arabic (RTL)**, **French**, and **English**, with 5 themes (`obsidian`, `light`, `sepia`, `oled`, `terminal`) and 4 layouts (`grid`, `list`, `masonry`, `newspaper`).
- **Persistent Local JSON Database**: Atomic disk persistence (`data/sources.json`, `data/articles-cache.json`, `data/user-profile.json`, `data/trends-history.json`) with rolling backups, OPML import/export, and JSON backup/restore.

## Quick Start

```bash
npm start
# or with auto-reload during development:
npm run dev
```

Open `http://127.0.0.1:3000` in your browser.

Run the automated test suite:

```bash
npm test
```

## Architecture & Folder Structure

```text
├── package.json            # "type": "module", Node >= 18, start/dev/test scripts
├── server/
│   ├── index.js            # Zero-dependency HTTP server (binds to 127.0.0.1)
│   ├── parser.js           # Tolerant RSS 2.0 / RSS 1.0 / Atom XML parser & canonicalizer
│   ├── ingest.js           # Conditional GET, retries, health tracking & feed discovery
│   ├── intelligence.js     # Server-side clustering, breaking detection & trends snapshots
│   ├── storage.js          # Atomic writes, write queue, rolling backups & pruning
│   ├── cache.js            # Bounded LRU + TTL cache
│   ├── routes/             # Route modules directory
│   └── lib/                # Shared server helpers directory
├── public/                 # Static web root (served exclusively)
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── sw.js               # Service worker (shell + stale-while-revalidate /api/articles)
│   ├── icons/icon.svg      # App & browser tab icon
│   ├── css/                # tokens.css, themes.css, layout.css, components.css
│   └── js/                 # app.js, ranker.js, noiseFilter.js, filters.js, ui.js, reader.js, storage.js, trends.js, feeds.js, i18n.js
├── test/
│   └── pulse.test.js       # node:test unit suite
└── data/                   # Runtime JSON caches & user profile (gitignored)
```

## API Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/articles` | `GET` | Paginated articles (`limit`, `cursor`, `q`, `topic`, `region`, `lang`, `source`, `since`, `until`, `hasImage`, `sort`) with gzip & `ETag` |
| `/api/refresh` | `POST` | Trigger background feed refresh |
| `/api/refresh-status` | `GET` | Poll live refresh progress (`completed/total`) |
| `/api/sources` | `GET/POST/DELETE` | Manage feed sources |
| `/api/sources/discover` | `POST` | Auto-discover RSS/Atom feed from a website URL |
| `/api/sources/test` | `GET` | Test a single source's health (`?id=...`) |
| `/api/state` | `GET/POST` | Load/save user profile, watchlist, custom rules, and settings |
| `/api/context` | `GET` | Algiers weather (Open-Meteo) and EUR/USD to DZD rates |
| `/api/read` | `GET` | Reader-mode article extraction (`?url=...`) |
| `/api/translate` | `GET` | Live translation (`?text=...&tl=...`) |
| `/api/trends/google` | `GET` | Google Trends RSS (`?geo=DZ`) |
| `/api/telegram` | `GET` | Public Telegram channel preview (`?channel=...`) |
| `/api/img` | `GET` | Safe image proxy (`image/*` only, 5 MB cap) |
| `/api/health` | `GET` | Server health & uptime |

## Keyboard Shortcuts

- `Ctrl/Cmd + K` — Open Command Palette
- `Esc` — Close active modal
