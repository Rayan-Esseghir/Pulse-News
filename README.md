# Pulse v5 — Algeria-First Personal News Reader

> **Live:** [https://pulse-news-y0w3.onrender.com](https://pulse-news-y0w3.onrender.com)

Pulse is a zero-dependency personal news reader built with vanilla ES modules, plain CSS and a small Node.js (>= 18) server that uses only built-in modules. It aggregates 100+ RSS/Atom sources across 20 topics, ranks them, clusters duplicate coverage, and presents them as an editorial newspaper front page with a distraction-free reader. Arabic (RTL), French and English are first-class.

> **Privacy:** `data/` is gitignored. Bookmarks, notes, watchlist and reading history live in `data/user-profile.json` on the server, with a `localStorage` mirror in the browser. Nothing is committed or shared.

## What's new in v5

- **Editorial redesign:** newspaper front page (lead story + secondary column + dense list), a compact-list layout, self-hosted fonts (Source Serif 4, Public Sans, IBM Plex Sans Arabic, Noto Naskh Arabic) with size-adjusted fallbacks.
- **Three themes + system default:** Paper, Dark, Sepia (design tokens in `public/css/tokens.css`).
- **Full-page reader** at `#/read/<id>`: server-side extraction, strict sanitizer, font size / serif-sans toggle, theme toggle, on-demand translation (AR/EN/FR), personal notes on saved articles, prev/next navigation, reading-progress bar.
- **Morning Edition:** a collapsible top-10 digest (Algeria first, then most-covered stories).
- **Command palette** (`Ctrl/Cmd + K`) for sections, sources, saved articles and actions.
- **Safer server:** SSRF-guarded fetching (`server/lib/ssrf.js`) for reader, OG and proxy endpoints, no-traversal static serving, request-size limits, atomic JSON writes with rolling backups.
- **Smarter ingestion:** conditional GET (ETag / Last-Modified), retry, per-source health tracking, auto-pause of dead sources after 10 consecutive failures, tolerant parser (RSS 2.0, RDF, Atom, CDATA, non-UTF-8 charsets, Google News publisher extraction, YouTube thumbnails/Shorts).
- **Accessible by default:** skip link, live announcer, focus-visible styles, 44px touch targets, logical CSS properties for RTL, reduced-motion support.

## Features

**Reading & curation**
- Topics: Algeria (pinned first), World, Tech, AI, Business, Sports, Science, Dev & Startups, Cybersecurity, Gaming, Cinema & Culture, Design, Auto & EVs, Motorsport, History, Ideas & Books, Curiosities, Health, Climate & Energy, Social & Video, plus a computed **Important** view.
- Views: Front Page, per-topic, Video, Saved, Trends, Social, Sources & Rules.
- Saved articles with notes, JSON export, and saved filter views (plus built-in smart views).
- Unread dots, visited dimming, "new since your last visit" divider, optional hide-read.

**Intelligence**
- **Ranking ("Top Stories"):** BM25F relevance against your watchlist/search + source signal tiers + cluster consensus + gravity time-decay + MMR diversity re-ranking (`public/js/ranker.js`). Estimated dates are penalised.
- **Clustering:** title-token Jaccard clustering across sources within 48h, with an entity map for AR/FR/EN (`server/intelligence.js`). Duplicate coverage collapses under the lead item ("Also reported by …").
- **Breaking detection:** recent + multi-source or watchlist hit.
- **Noise filter ("Clean Feed"):** meme, clickbait, emoji/caps/punctuation spam in AR/EN/FR (`public/js/noiseFilter.js`) with a "Hidden: N" reveal button.
- **Rules engine:** hide / promote / badge rules evaluated client-side. Starter rules ship by default; `profile.customRules` is honoured (no rule-builder UI yet).

**Search syntax**
`source:bbc` · `-source:cnn` · `topic:ai` · `region:dz` · `lang:ar` · `is:unread` · `is:saved` · `has:image` · `"exact phrase"` · `-exclude`

**Sources**
- Per-source priority (P1–P3), test, mute, enable/disable, delete; feed auto-discovery from a site URL (API); OPML **export**.
- Social: Mastodon trends, Bluesky trending topics, Reddit hot (best effort), Hacker News, Telegram public channels, YouTube channel feeds.
- Algiers weather and EUR/USD→DZD context endpoint, Google Trends by region.

## Quick start

```bash
npm start        # http://127.0.0.1:3000
npm run dev      # auto-reload
npm test         # node:test suite
```

Environment variables: `PORT` (default 3000), `HOST` (default `127.0.0.1`).

## Keyboard shortcuts

| Key | Action |
| :--- | :--- |
| `Ctrl/Cmd + K` | Command palette |
| `Esc` | Close popovers / leave reader |
| `j` / `k` | Next / previous article (opens first on list views) |
| `s` | Save / unsave current article (in reader) |

## Project structure

```text
├── package.json
├── server/
│   ├── index.js          # HTTP server, routes, refresh pipeline
│   ├── parser.js         # RSS/Atom parser, entity decoding, URL canonicalisation, language detection
│   ├── ingest.js         # Conditional GET, retries, health tracking, feed discovery
│   ├── intelligence.js   # Clustering, breaking detection, trends snapshots
│   ├── extractor.js      # Reader-mode extraction + allowlist HTML sanitizer
│   ├── storage.js        # Atomic writes, write queue, backups, pruning, source merge
│   ├── cache.js          # Bounded LRU + TTL cache
│   └── lib/ssrf.js       # Public-URL validation, DNS IP filtering, redirect/size guards
├── public/
│   ├── index.html, manifest.webmanifest, sw.js
│   ├── icons/icon.svg
│   ├── fonts/            # Self-hosted woff2 files
│   ├── css/              # fonts.css, tokens.css, base.css, components.css
│   └── js/               # app.js, ui.js, feeds.js, filters.js, ranker.js, noiseFilter.js,
│                         # reader.js, storage.js, trends.js, i18n.js, icons.js, commandPalette.js
├── test/pulse.test.js    # parser, clustering, boolean search, extractor/sanitizer tests
├── docs/AGENT_RULES.md   # Git workflow rules for AI-assisted phases
└── data/                 # Runtime JSON (gitignored)
```

## API reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/articles` | GET | Paginated articles (`limit`, `cursor`, `q`, `topic`, `region`, `lang`, `source`, `since`, `until`, `hasImage`, `sort`), gzip + ETag |
| `/api/refresh` | POST | Start background refresh |
| `/api/refresh-status` | GET | Refresh progress |
| `/api/sources` | GET / POST / PUT / DELETE | Manage sources |
| `/api/sources/test` | GET | Test one source (`?id=`) |
| `/api/sources/discover` | POST | Find a feed from a site URL |
| `/api/state` | GET / POST | Load / merge-save user profile |
| `/api/read` | GET | Reader extraction (`?url=`), SSRF-guarded |
| `/api/og` | GET | Open Graph image lookup, SSRF-guarded |
| `/api/proxy` | GET | Text proxy, SSRF-guarded |
| `/api/img` | GET | Image proxy (`image/*`, 5 MB cap) |
| `/api/translate` | GET | Translation via Google endpoint (`text`, `tl`) |
| `/api/trends/google` | GET | Google Trends RSS (`?geo=`) |
| `/api/social` | GET | Aggregated social posts |
| `/api/telegram` | GET | Public Telegram channel preview |
| `/api/context` | GET | Algiers weather + FX rates |
| `/health`, `/api/health` | GET | Uptime and refresh state |

## Known limitations

- **No authentication.** The API is intended for a single user. On a public host anyone who can reach it can read/modify your profile and sources. Keep it on localhost, or put it behind an auth proxy.
- The client ranks and filters only the articles it has loaded (60 per page); topic tabs do not yet query the server.
- Source test/discovery and `/api/img` use plain `fetch` rather than the SSRF-guarded fetcher.
- OPML and profile backups are export-only (no import UI).
- Rule builder UI and the rank-score breakdown display are not exposed yet (data exists in the model).
- Some UI strings in the reader and settings are English-only.
- Public hosts may block or rate-limit Reddit, Google News and some publishers.

## License

MIT — see `LICENSE`.
