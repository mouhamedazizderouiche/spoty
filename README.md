# Spoty — Spotify-Style Music & Offline PWA for iPhone

An installable iPhone & Web Progressive Web App styled after Spotify, powered by the free **Audius Public API** (full-length tracks, zero API keys required) with **IndexedDB offline downloads**, **Save MP3 to iPhone Files**, and **local MP3/M4A import**.

## Features
- **Spotify Dark Design:** `#121212` canvas, `#1f1f1f` surfaces, `#1ed760` green accents, dynamic album-art gradients, mobile bottom tab bar (`Home`, `Search`, `Your Library`), persistent mini-player, full-screen Now Playing sheet, and adaptive desktop sidebar.
- **Full-Length Streaming:** Trending tracks, Underground hits, Popular Playlists, Genre browsing, Artist pages, and live Search via `https://api.audius.co/v1`.
- **Offline Downloads on iPhone:** One-tap track or playlist download stored persistently in IndexedDB (`spoty-db`), playable in Airplane Mode with Offline Mode toggle, storage meter, and **Save MP3 to iPhone Files**.
- **Local Music Import:** Import `.mp3`, `.m4a`, `.wav`, or `.ogg` files directly from your iPhone Files app into Your Library.
- **Playback Controls:** Shuffle, Repeat (`Off` / `All` / `One`), interactive scrubber, Up Next Queue, Sleep Timer, Playback Speed (`0.75x–2x`), and iOS Lock Screen controls via Media Session API.

## Run Locally (Wi-Fi Testing)
```bash
npm install
npm run dev
```
Open the Network URL printed by Vite (e.g. `http://192.168.x.x:5173`) on your iPhone connected to the same Wi-Fi.

## Install on iPhone as a Standalone Offline App (Recommended)
iOS requires **HTTPS** to enable Service Worker offline caching for Home Screen apps:
1. Build the static bundle: `npm run build` (outputs to `dist/`).
2. Deploy `dist/` for free to **Vercel** (`npx vercel --prod`), **Netlify Drop** (`app.netlify.com/drop`), or **Cloudflare Pages**.
3. Open your HTTPS link in **Safari** on iPhone.
4. Tap **Share** (box with arrow) → **Add to Home Screen** → **Add**.
5. Launch **Spoty** from your Home Screen — download your favorite tracks and toggle **Offline Mode** in Your Library to listen anywhere!
