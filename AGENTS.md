# Project Knowledge Base & Reasoning Notes: YouTube No-Ads

Comprehensive architectural notes, system specifications, and contextual findings compiled from repository inspection for subsequent reasoning and development.

---

## 1. Project Overview & Intent

- **Name**: `youtube-no-ads` (v0.1.0 in [package.json](file:///app/package.json#L2))
- **Live Deployments**:
  - **Cloudflare Pages**: [https://youtube-no-ads.pages.dev/](https://youtube-no-ads.pages.dev/) (manual CLI deploy via `npm run deploy`)
  - **GitHub Pages**: automatic deployment on the `main` branch
- **Core Purpose**: A lightweight, zero-runtime-dependency client-side PWA for watching YouTube videos without advertisements.
- **Operational Mechanism**: Parses user-provided YouTube URLs (watch links, `youtu.be`, Shorts, Live, embeds, raw 11-char IDs, timestamps, and playlists), rewrites them into mirror player URLs at `https://yout-ube.com/watch?v={VIDEO_ID}`, and reconciles them into responsive `16:9` embedded `<iframe>` cards without reloading active players.

```mermaid
flowchart LR
    A["User Input / Web Share Target"] --> B["URL & Playlist Parser (src/url-parser.js)"]
    B --> C["Playlist Expander (src/playlist-expander.js)"]
    B --> D["Mirror URL Construction (yout-ube.com)"]
    D --> E["Keyed FeedReconciler (moveBefore / 16:9 iframes)"]
    B --> F["Persist to LocalStorage (src/storage.js)"]
```

---

## 2. Technical Stack & Environment

| Component | Technology / Tool | Version / Details |
| :--- | :--- | :--- |
| **Frontend Core** | Vanilla HTML5, Modern CSS3, JavaScript (ES Modules) | Zero runtime frameworks; layered CSS (`@layer`, `light-dark()`, `field-sizing`, `aspect-ratio`, `@container`) |
| **Bundler & Server** | [Vite](file:///app/vite.config.js) | v8.4.1; MPA mode (`appType: 'mpa'`), base `./`, Rolldown/Oxc drops `console`/`debugger` in production |
| **Deployment / Edge** | [Cloudflare Pages / Wrangler](file:///app/wrangler.jsonc) | Wrangler v4.171.0; output directory `./dist`; `compatibility_date`: `2026-12-04` |
| **Linting** | [ESLint](file:///app/eslint.config.mjs) | Flat config (`eslint.config.mjs`), ESLint v10.16.0 / `@eslint/js` v10.0.1, `globals` v17 for browser & service worker |
| **Testing** | [Vitest](file:///app/vitest.config.js) | v5.1.2 + `happy-dom`; `reporters: ['minimal']`, `silent: 'passed-only'`; 5 test suites (`61` tests) |
| **Service Worker / PWA** | [Workbox CDN](file:///app/public/sw.js) | v7.4.1; same-origin `NetworkFirst` for HTML/JS/CSS, `CacheFirst` for images, `skipWaiting` + `clientsClaim` |
| **Dev Containers** | Docker & DevContainer | Based on `mcr.microsoft.com/devcontainers/javascript-node:26` (`npm ci`) |
| **Cloud IDE** | Project IDX | Configured via [.idx/dev.nix](file:///app/.idx/dev.nix) using Node.js 26 (`stable-26.05`) |

---

## 3. Directory Layout & Key Files

```text
/app
├── .agents/
│   └── AGENTS.md               # Project-scoped rules & guidelines for Antigravity Gemini
├── .devcontainer/              # Dev container configuration (Docker Compose backend)
├── .idx/
│   └── dev.nix                 # Project IDX environment configuration
├── dist/                       # Production build output (managed by Vite / Wrangler)
├── public/
│   ├── icons/                  # Maskable icons (192px, 512px) & device screenshots
│   ├── manifest.json           # PWA manifest (id, standalone display, Web Share Target)
│   └── sw.js                   # Workbox 7.4.1 service worker (NetworkFirst HTML/JS/CSS)
├── src/
│   ├── main.js                 # App coordinator (theme, device mode, composer, share target, SW)
│   ├── styles.css              # Layered modern CSS (dimmed slate dark/light, 2-col landscape grid)
│   ├── url-parser.js           # YouTube video/playlist URL parser & Share Target extractor
│   ├── playlist-expander.js    # On-demand YouTube IFrame API playlist expander (10-video batches)
│   ├── feed-reconciler.js      # Keyed DOM reconciler preserving active iframes via moveBefore()
│   ├── device-mode.js          # Mobile vs Desktop mode & PWA display detector
│   ├── storage.js              # LocalStorage helpers for URL queue and theme preference
│   └── *.test.js               # Unit test suites (url-parser, playlist-expander, feed-reconciler, device-mode, storage)
├── index.html                  # Semantic HTML shell + synchronous FOUC-prevention script
├── package.json                # Dependencies, Node >=26 engine constraint, and npm scripts
├── vite.config.js              # Vite 8 bundler configuration
├── vitest.config.js            # Vitest 5 minimal reporter configuration
├── wrangler.jsonc              # Cloudflare Pages deployment configuration
├── eslint.config.mjs           # ESLint 10 flat configuration
├── README.md                   # User-facing project documentation
├── DEPLOYMENT.md               # Cloudflare Pages deployment guide
└── AGENTS.md                   # Project knowledge base (this file)
```

---

## 4. Key Architectural Decisions

### 4.1 URL Parsing & Mirror Construction ([src/url-parser.js](file:///app/src/url-parser.js))
- Supports `youtube.com/watch?v=...`, `m.youtube.com`, `music.youtube.com`, `youtu.be/{id}`, `/shorts/{id}`, `/live/{id}`, `/embed/{id}`, raw 11-character IDs, optional `t` / `start` timestamps, and playlist URLs (`/playlist?list=...`, `watch?v=...&list=...`).
- Rewrites video IDs to `https://yout-ube.com/watch?v={id}` (preserving `&t=...` when present).
- [`extractShareTargetLink`](file:///app/src/url-parser.js#L218) handles incoming Android PWA Web Share Target parameters (`url`, `text`, `title`) for both single videos and playlists.

### 4.2 Keyed Feed Reconciliation & Eager Iframes ([src/feed-reconciler.js](file:///app/src/feed-reconciler.js))
- Eagerly loads every `<iframe>` (no `loading="lazy"`) with `referrerpolicy="no-referrer"`, `allow="autoplay; encrypted-media; picture-in-picture"`, and `allowfullscreen="true"`.
- Skips DOM mutations when a card is already at its target index and uses feature-detected `Element.prototype.moveBefore()` (falling back to `insertBefore`) when reordering so active video playback state is preserved without reloading.

### 4.3 Modern Cinema UI & Dual Mobile Ergonomics ([src/styles.css](file:///app/src/styles.css))
- **Theme System**: `<meta name="color-scheme" content="light dark">` + synchronous inline FOUC script in [index.html](file:///app/index.html) + `light-dark()` tokens (with `prefers-color-scheme` and `[data-theme]` fallbacks) featuring a low-contrast dimmed slate dark palette (`#181a20` / `#21242c`) and cross-tab `storage` sync.
- **Device Mode Indicator**: Prominent full-width non-button status banner (`CURRENT VIEW · MOBILE MODE / DESKTOP MODE`) driven by [`src/device-mode.js`](file:///app/src/device-mode.js) so mobile users can immediately tell whether browser "Desktop site" mode is active.
- **Simulated-Desktop Touch Scaling**: `@media (pointer: coarse) and (min-width: 768px)` scales up the mode banner, controls, and inputs when a touch phone views a zoomed-out desktop viewport.
- **Wide Landscape Grid**: `@media (orientation: landscape) and (min-width: 768px)` displays 2 videos per row inside the `960px` max-width container (with single videos centered at half-width).

### 4.4 Client-Side Playlist Expansion ([src/playlist-expander.js](file:///app/src/playlist-expander.js))
- Lazy-loads `youtube.com/iframe_api` only when expanding a playlist; cues offscreen via `cuePlaylist()` → `YT.PlayerState.CUED` → `getPlaylist()`, then immediately destroys the player and removes the offscreen host.
- Pure `/playlist?list=...` URLs auto-expand; `watch?v=...&list=...` URLs show an opt-in **Expand playlist** bar starting from the linked video.
- Expands in safe **10-video batches** (`Load next 10`) to avoid freezing mobile browsers with too many simultaneous eager iframes, replacing the playlist line in-place so `localStorage` persists cleanly.
- Private account-only lists (`WL`, `LL`) are rejected upfront with an inline explanation; dynamic `RD...` mixes may still be restricted by YouTube's client IFrame API.

### 4.5 PWA & Service Worker ([public/sw.js](file:///app/public/sw.js), [public/manifest.json](file:///app/public/manifest.json))
- Uses `self.skipWaiting()` + `workbox.core.clientsClaim()`, deletes legacy caches (including old `html-cache`) on activation, and scopes all routes to `url.origin === self.location.origin`.
- Uses **`NetworkFirst`** (3s timeout) for HTML documents (stripping query params from document cache keys so `share_target` URLs don't bloat cache) and for JS/CSS assets, preventing stale HTML from referencing removed Vite-hashed bundles after deploys.
- Uses **`CacheFirst`** with bounded expiration for same-origin images.

---

## 5. Development Scripts & Workflow Cheat Sheet

| Command | Action | Notes |
| :--- | :--- | :--- |
| `npm run dev` | Starts Vite local dev server | Default port `5173` |
| `npm run build` | Compiles static site to `dist/` | Drops console logs & debugger calls |
| `npm run preview` | Serves `./dist` locally | Runs on port `4173` |
| `npm run build-n-preview` | Builds and starts preview server | Convenient single command |
| `npm run deploy` | Builds and deploys to Cloudflare Pages | Manual CLI deploy via Wrangler |
| `npm run lint` | Runs ESLint 10 flat config | Checks all `.js`, `.mjs`, `.cjs` (incl. `public/sw.js`) |
| `npm run test` | Runs Vitest once and exits | Uses `vitest.config.js` minimal reporter (failures + summary) |
| `npm run test:agent` | Runs Vitest with `--reporter=agent` | Compact token-efficient output for AI agents |
| `npm run test:watch` | Runs Vitest in watch mode | Interactive local development |
| `npx wrangler pages dev` | Emulates Cloudflare Pages | Tests edge hosting environment locally |

---

## 6. Future Improvement Ideas

1. **Playlist Expander Enhancement**: Increase the offscreen temporary `YT.Player` viewport in [src/playlist-expander.js](file:///app/src/playlist-expander.js) from `1×1` to `200×200`, and optionally add a Cloudflare Pages Function (`functions/api/playlist.js`) for reliable `RD...` YouTube Mix expansion with client fallback on GitHub Pages.
2. **Mirror Resilience**: Add an optional fallback player domain (e.g., `youtube-nocookie.com/embed/{id}`) alongside `yout-ube.com` in case the mirror experiences downtime.
3. **Fresh PWA Screenshots**: Update `public/icons/screenshots/` (`desktop.ss.jpg` and `mobile.ss.jpg`) at `>= 320px` width to reflect the redesigned UI and unlock Chrome's rich install prompt.
