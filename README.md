# YouTube No Ads PWA 🚀

A lightweight, zero-runtime-dependency Progressive Web App (PWA) client for YouTube. Paste YouTube links or playlists to watch videos seamlessly without ads through an embedded mirror player (`yout-ube.com`).

---

## 🚀 Deployment

- **Cloudflare Pages** (manual CLI deploy): Hosted at [https://youtube-no-ads.pages.dev/](https://youtube-no-ads.pages.dev/)
- **GitHub Pages** (automatic): Pushing to the `main` branch automatically builds and deploys.

### 1. Test Locally with Cloudflare Runtime
```bash
npx wrangler pages dev
```

### 2. Deploy to Cloudflare Pages via CLI
```bash
npm run deploy
```
*(Runs `npm run build`, authenticates with Wrangler, and deploys `./dist` to Cloudflare Pages)*

📖 For complete deployment instructions, container login tips, and rollbacks, see the [Deployment Guide](DEPLOYMENT.md).

---

## 🌐 Live Demo
Visit the live application hosted on Cloudflare Pages:
👉 **https://youtube-no-ads.pages.dev/**

---

## ✨ Features
* **Ad-Free Multi-Video Feed**: Parses standard watch URLs, `m.youtube.com`, `music.youtube.com`, `youtu.be`, Shorts, Live streams, embeds, raw 11-char IDs, and timestamps into responsive `16:9` embedded players.
* **Client-Side Playlist Expansion**: Paste `/playlist?list=...` to auto-expand in safe 10-video batches (or click **Expand playlist** on `watch?v=...&list=...` links) with zero backend or API key required.
* **Playback Preservation**: Keyed DOM reconciliation using `Element.prototype.moveBefore()` keeps active `<iframe>` players from reloading when adding or reordering links.
* **Responsive Cinema UI**: Dimmed slate dark mode & clean light mode (`light-dark()` + FOUC prevention + Auto/Dark/Light toggle), collapsible auto-growing URL queue, prominent **Mobile Mode / Desktop Mode** view banner, simulated-desktop touch scaling, and a 2-videos-per-row grid in wide landscape view.
* **Progressive Web App (PWA)**: Installable with Web Share Target support (share YouTube links or playlists directly from Android) and a deploy-safe `NetworkFirst` Workbox Service Worker.
* **Local Storage Persistence**: Remembers your URL queue and theme preference automatically.

---

## 🛠 Tech Stack
* **Frontend**: Vanilla HTML5, Layered Modern CSS3 (`@layer`, `light-dark()`, `field-sizing`, `aspect-ratio`, `@container`), ES Modules
* **Build Tool**: [Vite 8](https://vite.dev/) (`appType: 'mpa'`, Rolldown/Oxc minification)
* **Deployment Config**: [Wrangler](https://developers.cloudflare.com/workers/wrangler/) (`wrangler.jsonc`)
* **Offline Service Worker**: [Workbox 7.4.1](https://developer.chrome.com/docs/workbox/)
* **Linting & Testing**: [ESLint 10](https://eslint.org/) & [Vitest 5](https://vitest.dev/) + `happy-dom`

---

## 📁 Codebase Structure
```text
├── .agents/                 # AI assistant workspace instructions
│   └── AGENTS.md            # Project-scoped rules for Antigravity Gemini
├── .devcontainer/           # Docker Development Container setup (Node 26)
├── .idx/                    # Project IDX Nix configuration (Node 26)
├── public/                  # Static assets copied to dist/
│   ├── icons/               # PWA maskable icons (192px, 512px) & screenshots
│   ├── manifest.json        # PWA manifest (id, standalone display, share_target)
│   └── sw.js                # Workbox 7.4.1 Service Worker (NetworkFirst HTML/JS/CSS)
├── src/                     # Modular application source & unit tests
│   ├── main.js              # App coordinator
│   ├── styles.css           # Layered modern stylesheet
│   ├── url-parser.js        # YouTube video/playlist URL & Share Target parser
│   ├── playlist-expander.js # On-demand YouTube IFrame API playlist expander
│   ├── feed-reconciler.js   # Keyed DOM reconciler (moveBefore iframe preservation)
│   ├── device-mode.js       # Mobile vs Desktop mode & PWA display detection
│   ├── storage.js           # LocalStorage helpers
│   └── *.test.js            # Vitest unit test suites
├── index.html               # Semantic HTML shell + FOUC-prevention script
├── vite.config.js           # Vite 8 server and build config
├── vitest.config.js         # Vitest 5 minimal reporter config
├── eslint.config.mjs        # ESLint 10 flat config
├── wrangler.jsonc           # Cloudflare Pages deployment config
└── package.json             # Dependencies (Node >=26) and npm scripts
```

---

## 🚀 Getting Started

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) v26 or later installed.

### 1. Install Dependencies
```bash
npm ci
```

### 2. Running Local Development Server
```bash
npm run dev
```
Open [http://localhost:5173/](http://localhost:5173/) in your web browser.

### 3. Build & Production Preview
```bash
npm run build-n-preview
```

### 4. Running Linting and Tests
```bash
npm run lint
npm run test
```
*(Use `npm run test:watch` for interactive watch mode.)*

---

## 🛡️ License
Distributed under the **ISC License**. See `LICENSE` for more information.
