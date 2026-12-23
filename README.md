# FOCUS.TUBE

**One link. One video. Zero distractions.**

FOCUS.TUBE is a minimal, distraction-free YouTube cinema player built with React, Vite, Tailwind CSS, Three.js, and the official YouTube IFrame Player API. Paste a single YouTube video link, premiere, live stream, or playlist—watch in pure black Cinema Mode or audio-only Listener Mode without sidebars, recommendation feeds, or comments.

---

## Features

- **Liquid Glass Home Screen**: Interactive Three.js deep-space cosmic particle background with pointer repulsion behind translucent iOS Liquid Glass panels.
- **Cinema Mode**: Pure black (`#080808` / `#000000`) viewing environment centering a responsive 16:9 YouTube player (up to `1400px` wide) with external controls outside YouTube's official iframe controls.
- **Playlist Confirmation & Panel**:
  - Detects playlist URLs (`list=PLAYLIST_ID`) and asks for confirmation (`Yes, Play Playlist` / `No, Cancel`) before switching into dedicated Playlist Mode.
  - Displays scrollable playlist tracks with thumbnails, titles (or honest fallbacks when metadata is unavailable), track numbers, and click-to-jump navigation kept in sync with the player.
  - Never mixes playlist items with the individual Next Play queue.
- **Accidental Exit Protection**: Liquid Glass confirmation dialogs protect **Exit Playlist** (`"Exit Playlist?"`) and **Home** (`"Go back to Home?"`) across Cinema Mode and Listener Mode—preventing accidental taps while preserving your exact playback position and Next Play queue.
- **Next Play Queue (Max 5 Videos)**: Queue up to 5 individual YouTube videos separately from Playlist Mode with duplicate prevention, order controls, and automatic next-video advancement.
- **Listener Mode**: Pure black screen for lectures and podcasts featuring an ambient animated waveform, live timer, Play/Pause, Volume, Playback Speed, Playlist/Queue drawer, and Fullscreen controls while keeping audio playing continuously.
- **Offline Protection & Exact Playback Restoration**:
  - Continuously checkpoints video/playlist ID, playlist index, playback timestamp, speed, volume, and mute state in `localStorage`.
  - Shows a pure-black `"Oops! No Internet!"` screen (`"please don't tell me you don't have internet connection"`) on disconnect and requires clicking **Retry** on reconnect to restore the exact track and timestamp.
  - Prompts `"Continue where you left off?"` (`Resume`, `Start from Beginning`, `Dismiss`) on page refresh when a saved playlist session exists.
- **45-Minute Inactivity Auto-Pause**: Tracks mouse, click, keyboard, touch, and player controls across both Cinema Mode and Listener Mode (including live streams) and pauses after 45 minutes of inactivity.
- **Live Streams & Authorized Ad Mode**: Plays YouTube `/live/` streams wherever embedding is allowed and supports authorized-provider countdown/skip screens without interfering with official YouTube ads.

---

## Technology Stack

- **Frontend:** React 19, JavaScript (ES Modules)
- **Build Tool:** Vite 6
- **Styling:** Tailwind CSS v4 + custom Apple-inspired Liquid Glass CSS
- **3D Background:** Three.js (WebGL)
- **Icons:** Lucide React
- **Playback API:** Official YouTube IFrame Player API (`https://www.youtube.com/iframe_api`)
- **Testing:** Vitest, Testing Library, jsdom

---

## Screenshots

> Add captured screenshots to `docs/screenshots/` and link them below when ready.

- *Home Screen (Liquid Glass & Cosmic 3D Background)* — Coming soon
- *Cinema Mode & Playlist Panel* — Coming soon
- *Listener Mode (Ambient Audio Waveform)* — Coming soon
- *Accidental Exit Protection Dialogs* — Coming soon

---

## Installation

### Prerequisites

- [Node.js](https://nodejs.org/) v18+ (v20 recommended)
- `npm`

```bash
git clone https://github.com/About-Mayukh/FOCUS.TUBE.git
cd FOCUS.TUBE
npm install
```

---

## Development Setup

FOCUS.TUBE runs completely client-side using the official YouTube IFrame Player API and requires **no API keys, backend server, database, or secret environment variables**. See [`.env.example`](.env.example).

```bash
# Start Vite dev server
npm run dev
```

Open the local URL shown in your terminal (typically `http://localhost:5173`).

---

## How to Run & Test

```bash
# Development server
npm run dev

# Run all Vitest unit & integration tests
npm test

# Watch tests during development
npm run test:watch

# Build production web bundle into dist/
npm run build

# Preview production build locally
npm run preview
```

---

## Building for Windows (`FOCUS.TUBE Setup.exe`)

> **Architecture Status:** The current FOCUS.TUBE repository is a **web-only React + Vite application** and does not yet include an Electron wrapper (`electron/main.js`, `electron/preload.js`, `electron/updater.js`), `electron`, or `electron-builder` desktop packaging configuration.

To produce a native Windows installer (`FOCUS.TUBE Setup.exe`), complete the following manual steps first:

1. Install `electron` and `electron-builder` as dev dependencies (and `electron-updater` if desktop auto-updates are added).
2. Add Electron main/preload entry points loading `http://localhost:5173` in development and `dist/index.html` in production.
3. Add a Windows `build` configuration in `package.json` targeting `nsis` (`productName: "FOCUS.TUBE"`, app icon `.ico`) and run packaging on a Windows host (`windows-latest` runner in GitHub Actions or local Windows machine).

---

## Building for macOS (`FOCUS.TUBE.dmg`)

> **Architecture Status:** Native macOS `.dmg` packaging requires adding Electron (`electron/` + `electron-builder`) as noted above; no Electron desktop target is configured in this web repository yet.

Once Electron and `electron-builder` are configured for macOS (`dmg`, app icon `.icns`, Apple Developer signing/notarization certificates via CI secrets if distributing publicly), build on a macOS host (`macos-latest` runner in GitHub Actions or local Mac).

---

## Web Deployment (Fully Supported)

FOCUS.TUBE runs standalone in modern desktop and mobile browsers.

### Deploy to Vercel

1. Import `https://github.com/About-Mayukh/FOCUS.TUBE` in [Vercel](https://vercel.com).
2. Vercel automatically reads [`vercel.json`](vercel.json) (`npm run build`, output directory `dist`, SPA rewrite fallback).
3. Click **Deploy**.

### Deploy to GitHub Pages

[`vite.config.js`](vite.config.js) uses `base: './'` so static assets (including `focustube-logo.svg`) resolve cleanly under repository subpaths, and [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) automatically builds `dist/` and deploys it to GitHub Pages on every push to `main`.

1. Open your repository on GitHub: **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions** (instead of `Deploy from a branch`, which serves raw unbuilt `index.html` and produces a white page).
3. Push to `main` (or trigger **Deploy FOCUS.TUBE to GitHub Pages** manually in the **Actions** tab).

---

## GitHub Actions & Release Workflow

- **Continuous Integration ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):** Runs `npm ci`, `npm test`, and `npm run build` on every push or pull request targeting `main` and uploads the `dist/` build artifact without publishing any release.
- **Manual / Tag Release Build ([`.github/workflows/release.yml`](.github/workflows/release.yml)):** Runs only on manual `workflow_dispatch` or when intentionally pushing a semantic version tag (`v*.*.*`), building and archiving the verified `dist/` bundle. Once Electron desktop targets (`electron-builder` + `electron-updater`) and code-signing secrets are added later, Windows (`windows-latest`) and macOS (`macos-latest`) jobs can be added to the release workflow.

---

## Important YouTube & Browser Limitations

FOCUS.TUBE respects YouTube's Terms of Service and official embedding restrictions:

1. **YouTube Ads & Embed Restrictions:** FOCUS.TUBE uses the official YouTube IFrame Player API (`https://www.youtube.com/iframe_api`). YouTube's API does not expose ad countdown duration or programmatic ad skipping for YouTube ads, and FOCUS.TUBE never hides, mutes, blocks, or bypasses YouTube ads or owner embedding restrictions.
2. **Audio Waveform in Listener Mode:** Because YouTube's iframe is cross-origin, JavaScript cannot sample decoded audio via Web Audio API; Listener Mode uses an ambient CSS waveform animation synchronized to playback state.
3. **Browser Autoplay & Background Playback:** Browsers may pause unmuted autoplay on load or backgrounded mobile tabs according to OS and browser media policies.

---

## Project Folder Structure

```text
FOCUS.TUBE/
├── .github/
│   └── workflows/
│       ├── ci.yml                     # CI test & Vite production build workflow
│       ├── deploy-pages.yml           # Builds dist/ and deploys to GitHub Pages
│       └── release.yml                # Tag / manual web release artifact workflow
├── public/
│   └── focustube-logo.svg             # Official FT cosmic orbital logo
├── src/
│   ├── components/
│   │   ├── AuthorizedAdScreen.jsx     # Synchronized countdown overlay for authorized ads
│   │   ├── CinemaPlayer.jsx           # Main 16:9 cinema viewport, playlist/queue layout & shortcuts
│   │   ├── CosmicBackground.jsx       # Interactive Three.js starfield & repulsion background
│   │   ├── DeveloperDetails.jsx       # Developer details card & footer
│   │   ├── ExitConfirmationModal.jsx  # Liquid Glass accidental-exit confirmation dialogs
│   │   ├── FocusTubeLogo.jsx          # Reusable FT logo SVG component
│   │   ├── InactivityManager.jsx      # 45-minute inactivity auto-pause tracker & resume modal
│   │   ├── ListenerModeScreen.jsx     # Pure-black audio focus screen with ambient waveform
│   │   ├── Navbar.jsx                 # Liquid Glass top navigation pill
│   │   ├── NextPlayQueue.jsx          # Collapsible 5-video individual queue panel
│   │   ├── OfflineScreen.jsx          # Disconnection screen & Retry recovery trigger
│   │   ├── PlayerControls.jsx         # External player controls below YouTube iframe
│   │   ├── PlaylistConfirmation.jsx   # Confirmation dialog for detected playlist URLs
│   │   ├── PlaylistPanel.jsx          # Scrollable playlist track list & active indicator
│   │   ├── SessionRecoveryModal.jsx   # Refresh/reopen "Continue where you left off?" dialog
│   │   ├── SettingsPanel.jsx          # Local preferences, clear actions & authorized ad preview
│   │   └── VideoInput.jsx             # Homepage URL validation & Queue/Play form
│   ├── hooks/
│   │   ├── useAuthorizedPlayback.js   # Authorized ad event state hook
│   │   └── useYouTubePlayer.js        # Official YouTube IFrame API wrapper & restoration engine
│   ├── test/
│   │   ├── app.test.jsx
│   │   ├── authorizedAd.test.jsx
│   │   ├── exitProtection.test.jsx
│   │   ├── listenerMode.test.jsx
│   │   ├── playlistRestoration.test.jsx
│   │   ├── setup.js
│   │   ├── v2Features.test.jsx
│   │   └── youtube.test.js
│   ├── utils/
│   │   ├── authorizedAdProvider.js
│   │   ├── liquidGlass.js
│   │   ├── storage.js                 # Backward-compatible localStorage playback/queue helpers
│   │   └── youtube.js                 # URL parsing, validation, error mapping & time formatting
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── .env.example
├── .gitignore
├── index.html
├── LICENSE
├── package.json
├── package-lock.json
├── README.md
├── vercel.json
└── vite.config.js
```

---

## License

Licensed under the [MIT License](LICENSE) — Copyright © 2026 Mayukh Dey.
