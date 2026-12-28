# Spoty — Spotify-Style Music Player (iOS Native IPA & PWA)

A Spotify-styled music streaming & offline player for iPhone and Desktop featuring a **4K ambient 2D canvas UI**, **2D Spinning Vinyl mode**, **Smart Fuzzy / Arabizi Search**, **Automatic Country Detection**, **LRCLIB Live Synced Lyrics**, **YouTube Full-Song Mode**, **Audius & Internet Archive full MP3s**, **24/7 Live Radio**, and **IndexedDB Offline Downloads**.

## Install Directly on iPhone as a Native `.ipa` App (From Windows)

Because iOS `.ipa` files must be compiled by macOS Xcode, this repo includes a ready-to-run **GitHub Actions cloud Mac workflow** (`.github/workflows/build-ios-ipa.yml`):

1. **Push this folder to a GitHub repository** (public or private — GitHub gives free macOS build minutes):
   ```bash
   git remote add origin https://github.com/<your-username>/spoty.git
   git push -u origin master
   ```
2. Open your repo on GitHub → click the **Actions** tab → click **Build iOS IPA (Spoty)** → wait ~3–4 minutes → download the **`Spoty-iOS-IPA`** artifact and unzip **`Spoty-iOS.ipa`**.
3. On your Windows PC, install **[Sideloadly](https://sideloadly.io/)** (or **AltStore**) and plug your iPhone in via USB.
4. Drag **`Spoty-iOS.ipa`** into Sideloadly, enter your Apple ID, and click **Start**.
5. On your iPhone, go to **Settings → General → VPN & Device Management** → tap your Apple ID → **Trust**.
6. Open **Spoty** directly from your iPhone Home Screen! Go to **Your Library** and paste your free **YouTube Data API v3 key** to enable full-length playback for all songs.

*(Note: With a free Apple ID, Apple requires refreshing sideloaded apps every 7 days in Sideloadly/AltStore — Sideloadly supports automatic Wi-Fi refresh!)*

## Alternative: Permanent No-Expiry Home Screen App (PWA via HTTPS)
1. Run `npm run build` (outputs to `dist/`).
2. Drag and drop `dist/` onto [app.netlify.com/drop](https://app.netlify.com/drop) (or deploy to Vercel).
3. Open the HTTPS link in iPhone **Safari → Share → Add to Home Screen → Add**.

## Local Development
```bash
npm install
npm run dev
npm test
```
