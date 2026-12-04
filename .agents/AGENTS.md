# Project-Scoped Rules for YouTube No-Ads (youtube-no-ads)

Welcome to the **YouTube No-Ads** project. This document serves as a guideline and reference for Antigravity Gemini when working on this codebase.

## 1. Project Overview & Architecture
This project is a lightweight, zero-runtime-dependency Progressive Web App (PWA) mirror client for YouTube. It parses YouTube URLs (standard watch links, `youtu.be`, Shorts, Live, embeds, raw IDs, timestamps, and playlists) and embeds them via a mirror domain (`https://yout-ube.com/watch?v={ID}`) in a responsive ad-free player feed.

### Tech Stack
- **Frontend**: Vanilla HTML5, layered modern CSS3 (`src/styles.css`), and ES Modules (`src/*.js`).
- **Build Tool / Bundler**: Vite 8 (configured in `mpa` mode with `base: './'` and Rolldown/Oxc production minification dropping `console`/`debugger`).
- **Service Worker / PWA**: Workbox 7.4.1 service worker (`public/sw.js`) with same-origin `NetworkFirst` for HTML/JS/CSS and `CacheFirst` for images.
- **Linting & Testing**: ESLint 10 (`eslint.config.mjs`) and Vitest 5 (`vitest.config.js` + `happy-dom`).
- **Deployment & Hosting**: Manual Cloudflare Pages deploys via Wrangler (`wrangler.jsonc` → `./dist`); automatic GitHub Pages deploys on `main`.
- **Development Environments**:
  - **Project IDX**: Nix environment (`.idx/dev.nix`) specifying Node 26 (`stable-26.05`).
  - **Docker Dev Container**: Dev container configuration (`.devcontainer/devcontainer.json`, `Dockerfile`, and `compose.dev.yml`) using `javascript-node:26`.

---

## 2. Directory Structure
Here is an overview of the key directories and files:
- `index.html` - Semantic HTML entry shell and synchronous FOUC-prevention script.
- `package.json` - Project metadata, Node `>=26` engine requirement, dev dependencies, and npm scripts.
- `vite.config.js` - Vite 8 build and dev server configuration.
- `vitest.config.js` - Vitest 5 config (`reporters: ['minimal']`, `silent: 'passed-only'`).
- `eslint.config.mjs` - ESLint 10 flat config (browser + service worker globals).
- `wrangler.jsonc` - Cloudflare Wrangler configuration mapping `./dist`.
- `public/` - Static assets copied verbatim to `dist/`:
  - `sw.js` - Workbox 7.4.1 service worker (`NetworkFirst` HTML/JS/CSS, `CacheFirst` images, `skipWaiting` + `clientsClaim`).
  - `manifest.json` - PWA manifest (`id: "./"`, `standalone` display, `share_target`).
  - `icons/` - Application launcher icons (192px, 512px maskable) and screenshots.
- `src/` - Modular frontend source and Vitest unit test suites:
  - `main.js` - Application coordinator (theme sync, device mode banner, composer, playlist expansion, share target, SW registration).
  - `styles.css` - Layered modern CSS (`@layer`, `light-dark()`, `field-sizing`, `aspect-ratio`, `@container`, 2-col landscape grid, simulated-desktop touch scaling).
  - `url-parser.js` & `url-parser.test.js` - YouTube video/playlist parsing, mirror URL builder, and Web Share Target extraction.
  - `playlist-expander.js` & `playlist-expander.test.js` - Client-side YouTube IFrame API playlist expander with 10-video batching.
  - `feed-reconciler.js` & `feed-reconciler.test.js` - Keyed DOM reconciler preserving live `<iframe>` playback via `moveBefore()`.
  - `device-mode.js` & `device-mode.test.js` - Mobile vs Desktop mode and PWA display detector.
  - `storage.js` & `storage.test.js` - `localStorage` persistence for URLs and theme overrides.
- `.agents/AGENTS.md` - Workspace instructions and rules for Antigravity Gemini (this file).

---

## 3. Script Reference & Commands
Always use the following npm scripts to manage the project:
* **Start local development server**: `npm run dev`
* **Build application for production**: `npm run build`
* **Preview production build locally**: `npm run preview`
* **Build and preview in one step**: `npm run build-n-preview`
* **Deploy to Cloudflare Pages**: `npm run deploy`
* **Run ESLint checker**: `npm run lint`
* **Run Unit/Integration tests (non-interactive)**: `npm run test` (or `npm run test:agent` for compact AI-agent output; `npm run test:watch` for interactive watch mode)

---

## 4. Coding Standards & Guidelines
When adding features or refactoring, follow these design and development constraints:

### 1. Structure and Separation of Concerns
- Keep markup in [index.html](file:///app/index.html), styles in [src/styles.css](file:///app/src/styles.css) (using `@layer` and semantic tokens), and modular client logic in `src/*.js` with colocated `src/*.test.js` unit tests.
- Ensure any links pointing to files use proper markdown file URLs (e.g., `[index.html](file:///app/index.html)`).

### 2. Mirror and URL Compatibility
- Preserve compatibility with all supported YouTube formats: standard watch URLs, `m.youtube.com`, `music.youtube.com`, `youtu.be`, `/shorts/`, `/live/`, `/embed/`, raw 11-character IDs, timestamps (`t`/`start`), and playlist URLs (`list=`).
- Mirror URLs resolve to `https://yout-ube.com/watch?v={ID}` (with optional `&t=...`). Verify any parser changes with `npm run test`.
- Keep `<iframe>` loading eager (no `loading="lazy"`) and preserve active iframe DOM nodes via `moveBefore()` / keyed reconciliation.

### 3. PWA & Service Worker
- [public/sw.js](file:///app/public/sw.js) uses same-origin `NetworkFirst` (3s timeout) for documents, scripts, and styles (to avoid stale HTML referencing old Vite-hashed assets after deploy) and `CacheFirst` for same-origin images.
- Keep [public/sw.js](file:///app/public/sw.js) and [public/manifest.json](file:///app/public/manifest.json) in sync whenever offline behavior, caching, or PWA metadata changes.

### 4. Preservation of Comments
- Preserve all existing code comments and JSDoc annotations unless explicitly requested to change them.
