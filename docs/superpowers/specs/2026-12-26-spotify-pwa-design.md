# Spotify-Style Music Streaming & Offline Download PWA — Design Document

**Date:** 2026-12-26  
**Target Platform:** iPhone (iOS Safari / Installable Home Screen PWA) + Desktop Web  
**Status:** Draft (Pending User Approval)

---

## 1. Intent & Why

The user wants a music application for their iPhone that looks and feels like Spotify, supports full-length music streaming using a free music API, and lets them download songs to their phone for offline listening — without requiring a Mac, Xcode, or a paid Apple Developer account.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Faithful Spotify Mobile Design:** Dark `#121212` background, `#181818`/`#282828` elevated cards, `#1DB954` vibrant green accents, dynamic album-art color gradients in Now Playing and detail headers, bottom navigation bar (`Home`, `Search`, `Your Library`), persistent mini-player docked above the tab bar, and a full-screen slide-up Now Playing player.
- **Full-Length Free Music Streaming:** Powered by the free, no-API-key **Audius Public API** (`https://api.audius.co/v1`), providing millions of full-length tracks, trending charts, genre browsing, artist pages, playlists, and live search.
- **Complete Spotify-Style Playback Controls:**
  - Play / Pause, Previous / Next track, interactive progress scrubber with elapsed and remaining/total duration.
  - Shuffle and Repeat (`Off` → `All` → `One`).
  - **Up Next Queue** drawer (view upcoming tracks, add to queue, remove from queue, jump to track).
  - **Sleep Timer** (15m / 30m / 45m / 60m / End of track) and **Playback Speed** selector.
  - **iOS Lock Screen & Control Center integration** via the Web Media Session API (`navigator.mediaSession`) with track title, artist, artwork, play/pause, next/previous, and seek.
- **Offline Downloads on iPhone:**
  - One-tap download on individual tracks or entire playlists, with circular progress indicator and Spotify-style green downloaded badge.
  - Downloaded audio files (Blobs) and cover art are stored persistently in **IndexedDB** so tracks play completely offline (including Airplane Mode).
  - **Offline Mode** toggle that filters/prioritizes downloaded and imported songs and prevents failed network calls.
  - Storage management in Library (view total downloaded size, remove individual downloads, or clear all downloads).
  - **"Save MP3 to Files"** button to export a downloaded track directly to the iPhone Files app.
- **Local Music Import:**
  - "Import from Files" option in Your Library so the user can import `.mp3`, `.m4a`, `.wav`, or `.ogg` files already on their iPhone into the app's IndexedDB storage, playable in playlists, queue, and offline mode.
- **Library & Personalization (Local Persistence):**
  - **Liked Songs** auto-playlist with heart/checkmark toggle everywhere.
  - **Custom Playlists** (create, rename, delete, add/remove tracks, download whole playlist).
  - **Recently Played** history and **Saved Artists**.
- **Installable iPhone PWA:**
  - Full `manifest.webmanifest`, iOS `apple-mobile-web-app-capable` meta tags, `viewport-fit=cover` safe-area inset handling (Dynamic Island / notch + home indicator), custom generated app icons (`192x192`, `512x512`, `apple-touch-icon.png`), and a Workbox Service Worker (`vite-plugin-pwa`) precaching the app shell so the app launches even when offline.

### Non-Goals
- User accounts, login/auth, or cloud sync across devices.
- Backend server or external database (the app is 100% client-side static assets).
- Streaming DRM-protected Spotify, Apple Music, or YouTube Music catalogs.
- Social features (real-time Jam sessions, friend activity feeds) or podcasts/audiobooks.

### Anti-Goals
- **30-second previews** disguised as full tracks — every playable track must be full-length.
- **Broken offline experience** — launching the installed PWA in Airplane Mode must load the full UI and play downloaded/imported tracks without errors.
- **Desktop-only or clipped iOS layout** — must use `100dvh`, respect `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`, avoid horizontal scroll leaks, and have comfortable touch targets (≥ 44px).
- **Storage crashes** — audio blobs must live in IndexedDB (never `localStorage`), with graceful error handling if iOS storage quota is reached.

---

## 3. Constraints

- **Development Environment:** Built on Windows (`c:\Users\ademd\Downloads\music`); no Mac/Xcode available.
- **Zero API Keys / Zero Paid Services:** Must work out of the box with no user-supplied secrets.
- **iOS PWA Requirement:** Installing a PWA with Service Worker offline support on iPhone requires HTTPS (e.g., deploying the built static `dist/` folder to Vercel/Netlify/Cloudflare Pages, or tunneling locally with HTTPS). Local LAN HTTP works for testing streaming/UI, and instructions for one-step free HTTPS hosting will be included.
- **Audius CORS & Redirects:** Audius `/v1/tracks/{id}/stream` redirects to a content node. The download manager must fetch with CORS support and handle redirect/blob conversion cleanly, showing a clear fallback message if a specific track's node blocks CORS fetch.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **1. Installable iPhone PWA** | React + Vite + TypeScript + Tailwind CSS + Audius API + IndexedDB offline storage + Service Worker + local MP3 import. Installed via Safari → Share → Add to Home Screen. | Works immediately on iPhone as a standalone full-screen home-screen app with zero Apple fees. Slight iOS Safari limits on background playback aggressiveness and storage quota (a few GB). | **Selected** |
| **2. React Native (Expo)** | Native iOS app running in Expo Go or built via Expo EAS. | True native background audio and filesystem downloads, but requires Expo Go or a paid \$99/year Apple Developer account for a standalone home-screen icon. | Rejected |

---

## 5. Decisions Made

### Decided by the User
- **Platform:** iPhone (Approach 1 — Installable PWA).
- **Music Source:** Free music API (full tracks) + ability to download to phone.
- **Design & Features:** Spotify visual design and core feature set.

### Builder Calls (Proposed Defaults — User Can Override)
- **App Name:** **Spoty** (clean Spotify-inspired branding with `#1DB954` green waveform/circle icon; easy to rename).
- **Tech Stack:** React 19 + TypeScript + Vite + Tailwind CSS v4 + `lucide-react` + `idb` (IndexedDB helper) + `vite-plugin-pwa` (Workbox).
- **Music API:** Audius Public REST API (`https://api.audius.co/v1`) with `app_name=SpotyPWA`.
- **Responsive Layout:** Mobile-first Spotify iOS layout (bottom tab bar, mini-player, full-screen Now Playing) that also adapts cleanly on desktop screens (centered mobile app experience or adaptive sidebar on wide viewports — we'll use an adaptive Spotify layout: full-bleed mobile UI on phones `< 768px` and Spotify's left-sidebar + bottom-bar layout on desktop `>= 768px`).
- **Audio Engine:** Single persistent HTML5 `<audio>` instance managed in a React Context/store so playback never interrupts when switching tabs or views. When a track is downloaded in IndexedDB, the engine automatically plays from a local `URL.createObjectURL(blob)` instead of hitting the network.

---

## 6. Architecture & Screen Map (High-Level)

- **Screens / Views:**
  1. **Home:** Dynamic time-of-day greeting ("Good evening"), 2x3 Quick-Pick grid (Liked Songs, Downloads, Recently Played, Top Mixes), horizontal carousels for *Trending Now*, *Underground Hits*, *Hip-Hop & Rap*, *Electronic*, *Lo-Fi & Chill*, and *Popular Playlists*.
  2. **Search:** Sticky search bar with instant debounced search (Tracks / Artists / Playlists tabs) + recent searches; when empty, Spotify's colorful 2-column *Browse All* genre grid (Hip-Hop, Electronic, Pop, Rock, Lo-Fi, R&B, Latin, Ambient, etc.).
  3. **Your Library:** Filter chips (`Playlists`, `Downloads`, `Liked Songs`, `Imported`), Offline Mode toggle, storage meter, `+` Create Playlist button, `Import MP3` button, and list of user playlists/collections.
  4. **Playlist / Artist / Collection Detail View:** Hero cover art with dynamic gradient header, Play & Shuffle green FAB, Download All toggle, and tracklist with per-track play/like/download/queue menu (`...`).
  5. **Now Playing (Full-Screen Sheet):** Dynamic album-art gradient background, large artwork, track/artist info, Like button, Download button (with Save to Files option), interactive seek bar, Shuffle / Prev / Play-Pause / Next / Repeat controls, Queue button, Sleep Timer, and Speed control.
- **Data Layer:**
  - `src/services/audiusApi.ts`: Trending, underground, genre tracks, search, playlists, artist tracks, and stream URL builder.
  - `src/services/offlineDb.ts`: IndexedDB (`spoty-db`) with stores for `tracks` (metadata + audio Blob + cover Blob for downloaded/imported tracks), `playlists`, `likedIds`, and `recentHistory`.
  - `src/context/PlayerContext.tsx`: Playback state, queue, shuffle/repeat, sleep timer, Media Session API bindings, and automatic offline-first blob resolution.

---

## 7. What's Left to the Builder

- Exact component tree, state management details, and Tailwind styling tokens.
- Dynamic dominant-color extraction from album artwork (canvas sampler with safe dark fallback).
- Service Worker Workbox runtime caching strategy for app shell and artwork images.
- Local MP3 metadata parsing (lightweight ID3/filename parser without bloated dependencies).
- Unit/integration verification tests and production build verification.
