# FNHub — Fortnite Companion App

A clean, fast Fortnite companion site built with **React**, **TypeScript** and **Tailwind CSS**. Browse today's Item Shop in the in-game order, search more than 20,000 cosmetics, explore the Battle Royale map, look up player stats, read the latest news and find every game mode.

**Live site:** [fortnitehub.vercel.app](https://fortnitehub.vercel.app)

![FNHub Item Shop](./screenshots/item-shop.png)

---

## Features

### Item Shop
- Today's shop in the **same section order as the game** (uses the shop's `layout.rank`)
- Cards use each offer's **real in-game tile colours** and the game's own shop art; bundles marked as wide show as wide banners
- Tabs for **All**, **New** and **Leaving Soon**, plus a **Filter** window: tick item types (with counts) and sort by shop order or price
- Countdown to the daily reset (00:00 UTC) and time left on every item
- Item window with description, set, series, release date, price and time left, and round buttons to switch to the **LEGO** or **Fall Guys** version
- Bundle window showing every item inside
- Duplicate "virtual" offers from the API are hidden, so counts match the real shop

### Cosmetics
![Cosmetics](./screenshots/cosmetics.png)

- **20,000+ cosmetics** from `/v2/cosmetics`: outfits, emotes, pickaxes, back blings, gliders, kicks, wraps, **Jam Tracks**, **instruments**, **cars** and **LEGO kits**
- Ordered like fortnite.gg: newest first, grouped by set, **outfit first** and then the rest of its set
- Search by name, set or Jam Track artist; category bar whose counts follow your search
- Filter window for rarity / series, chapter introduced and sort order
- Detail window with **styles** (click to preview), LEGO / Fall Guys versions, unlock requirements and a YouTube preview link
- Jam Tracks show artist, year, BPM, length and difficulty bars
- Loads the latest additions first, then the full library in the background; infinite scroll

### Battle Royale Map
![Map](./screenshots/map.png)

- Full-screen map with smooth zoom (scroll, double-click, pinch) and drag to move
- Labels drawn by the site from the API's location data, so they are clickable and searchable
- Layers: **Locations**, **Landmarks** (appear as you zoom in) and the **A–J / 1–10 grid**
- Search with instant results; clicking a place shows its grid square and height
- **Measure** the distance between two points, and drop numbered **pins** to plan a route (saved in your browser)
- Live readout of the grid square and nearest location under the cursor

### Player Stats
![Stats](./screenshots/stats.png)

- Search any player; Epic Games, PlayStation and Xbox are checked at the same time
- **Lifetime** or **This season**, split by input (keyboard & mouse, controller, touch)
- Headline numbers (wins, kills, K/D, matches) plus a per-mode table (Solo, Duo, Squad, LTM)
- Clear messages for a missing player, no matches this season, or private stats
- Shareable links such as `/stats?name=Ninja&time=season`

### Player Count (Islands)
![Player Count](./screenshots/players.png)

- **Live player count**: Epic's official whole-game numbers: online now (lobby included), in-match now, 24-hour and 7-day peaks, and a 1 hour / 1 day / 1 week chart
- **Epic modes** (Battle Royale, Reload, LEGO Fortnite, Blitz, Save the World…), **top creators** and **top islands right now**, each with players now and 24h peak
- **Top islands by genre**: Epic's hourly ranking for 13 genres (Horror, Shooter, Party & Mini Games…), and island pages show badges like "#1 in Horror"
- Search any island code (or paste its fortnite.com link) for players now, peak players, plays, minutes played, retention and a 24-hour / 7-day player chart
- Data from Epic's official Fortnite Ecosystem API (free, no key)

### Status
![Status](./screenshots/status.png)

- **Is Fortnite down?** Servers online / issues / down, login queue on or off, and scheduled update downtime
- All 9 Fortnite services (Login, Matchmaking, Item Shop…) and an uptime history (24h / 7d / 30d / 90d) with the outages and update downtimes behind it
- From Epic's official status page (`status.epicgames.com`) and login waiting room, served by `/api/status` (cached 1 minute)

### News
![News](./screenshots/news.png)

- Top story, a grid of other news, and Save the World announcements
- Tabs only for sections that currently have news
- Article window with the full text, the embedded video when there is one, and a link to fortnite.com

### Game Modes
![Game Modes](./screenshots/playlists.png)

- `/v1/playlists` returns 900+ raw playlists from the game files; FNHub hides test and placeholder modes and merges copies into **~100 real modes**
- Grouped the way players know them: Battle Royale, Reload, Blitz Royale, Fortnite OG, Ranked & Tournaments, Limited Time, Rocket Racing, Festival, LEGO Fortnite, Party Royale
- Search, filter by group and by **Build / Zero Build**, and a detail window with team size, player count and first-seen date

---

## Tech stack

| Technology | Purpose |
|---|---|
| **React 19** + **TypeScript** | UI |
| **Vite 8** | Build tool and dev server |
| **Tailwind CSS v4** | Styling |
| **React Router 7** | Client-side routing |
| **Barlow Condensed** (via Fontsource) | Display font, bundled with the site |
| **Vercel** | Hosting, serverless API proxy, CDN caching, Analytics and Speed Insights |
| **[fortnite-api.com](https://fortnite-api.com)** | Data source |

---

## How it works

```
Browser ──► /api/proxy?path=v2/shop ──► Vercel function (api/proxy.ts) ──► fortnite-api.com
                     ▲                              │
                     └──── cached on Vercel's CDN ◄─┘
```

- **API key stays on the server.** The browser only talks to `/api/proxy`. The proxy adds `FORTNITE_API_KEY`, only allows the endpoints and query parameters the site uses, and passes the JSON through untouched.
- **CDN caching.** Successful responses are cached by Vercel's CDN, so most visitors never wait on the API:

  | Endpoint | Cached for |
  |---|---|
  | Shop | until the next 00:00 UTC reset |
  | Cosmetics, map, playlists | 1 hour |
  | New cosmetics, news | 15 minutes |
  | Player stats | 5 minutes per player |
  | Errors (e.g. player not found) | never |

- **Data logic lives in `src/lib/`**, separate from the pages: shop ordering and tiles, cosmetics normalising and set-grouped sorting, playlist clean-up, map coordinates, rarity colours.

---

## Getting started

### Prerequisites
- Node.js 18+
- A free API key from [dash.fortnite-api.com](https://dash.fortnite-api.com) (log in with Discord). It is only needed for player stats; everything else works without one.

### Install

```bash
git clone https://github.com/notAnKy/fortnitehub.git
cd fortnitehub
npm install
cp .env.example .env   # then add your key: FORTNITE_API_KEY=your_api_key_here
```

### Run locally

The pages fetch data through the `/api/proxy` serverless function, which plain `npm run dev` (Vite) does not run. Use the Vercel CLI so the function runs too:

```bash
npm i -g vercel
vercel login
vercel link     # once, to link the folder to your Vercel project
vercel dev
```

### Build

```bash
npm run build   # type-check and build to dist/
npm run lint
```

### Deploy

Push to the GitHub repository connected to Vercel, and set `FORTNITE_API_KEY` in the Vercel project's environment variables.

---

## Project structure

```
api/
└── proxy.ts                     # Serverless proxy: allow-list, API key, CDN caching
src/
├── api/fortniteApi.ts           # Fetch functions for each endpoint
├── components/
│   ├── layout/Navbar.tsx
│   ├── shop/                    # Shop card, item window, bundle window
│   ├── cosmetics/               # Cosmetic card and detail window
│   └── ui/                      # Shared filter window, LEGO/Fall Guys switch
├── hooks/                       # useItemShop, useEscape
├── lib/
│   ├── shop.ts                  # Shop order, tile colours and images, time left
│   ├── cosmetics.ts             # All cosmetic types in one shape, set-grouped sort
│   ├── playlists.ts             # Turns raw playlists into clean game modes
│   ├── map.ts                   # Game coordinates → map, grid, distances
│   └── rarity.ts                # Rarity and series colours
├── pages/                       # Shop, Cosmetics, Map, Stats, News, Playlists, NotFound
├── types/fortnite.ts            # API types
├── App.tsx                      # Routes
└── main.tsx                     # Entry point
```

---

## API endpoints used

| Endpoint | Used for |
|---|---|
| `GET /v2/shop` | Item Shop |
| `GET /v2/cosmetics` | All cosmetics (BR, Jam Tracks, instruments, cars, LEGO kits) |
| `GET /v2/cosmetics/new` | Latest additions (loaded first, and the NEW labels) |
| `GET /v1/map` | Map image and locations |
| `GET /v2/stats/br/v2` | Player stats (needs the API key) |
| `GET /v2/news` | News |
| `GET /v1/playlists` | Game modes |
| Epic Ecosystem API (`api.fortnite.com/ecosystem/v1`) | Player Count page (called directly, and by `/api/live` and `/api/genres`) |

---

## Maintenance notes

- **Map labels after a new season.** `/v1/map` gives locations in game coordinates. The three numbers at the top of [`src/lib/map.ts`](src/lib/map.ts) convert them to positions on the map image; they were measured against fortnite-api's labelled map. If a new map makes the labels look shifted, those numbers need re-measuring.
- **Game modes.** New internal game types or test-playlist names may need adding to the lists in [`src/lib/playlists.ts`](src/lib/playlists.ts).
- **Player count / top islands.** The totals and chart come straight from Epic's whole-game numbers (`/metrics/...` in the Ecosystem API). Epic has no "most played" list, so the tables rank Epic's own modes and ~40 popular islands tracked in [`api/_popularIslands.ts`](api/_popularIslands.ts). All of it is served by `/api/live` (cached 10 minutes). Run `npm run islands:update` every few weeks to rescan Epic's island list and refresh it (takes ~3 minutes); add creators or map names to watch at the top of [`scripts/update-popular-islands.mjs`](scripts/update-popular-islands.mjs).

---

## Disclaimer

FNHub is a fan-made project and is **not affiliated with, endorsed by, or connected to Epic Games**. Fortnite and all related assets are trademarks of Epic Games, Inc. Data is provided by [fortnite-api.com](https://fortnite-api.com), a community-run, unofficial API. This project is for educational and portfolio purposes.
