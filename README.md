# Z-Remote — Control your Xbox One with your Phone over WiFi

> Complete, smooth controls for browsing apps, Edge, YouTube, Netflix, Store — from your phone. **Now with native Android APK — Direct mode (phone → Xbox) + Server mode (hybrid).**

Z-Remote speaks the Xbox SmartGlass protocol over your local WiFi (UDP 5050). Use it as a PWA *or* install the APK for best reliability.

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Xbox One](https://img.shields.io/badge/Xbox%20One-supported-107C10)
![PWA](https://img.shields.io/badge/PWA-ready-blue)
![APK](https://img.shields.io/badge/APK-Capacitor%20Android-success)

---

## 📲 Install APK (recommended — most reliable & beautiful)

Every push to `main` / `arena/ae57aded-z-remote` builds a **Debug APK** automatically.

1. Go to **GitHub → Actions → Build Z-Remote APK → latest run → Artifacts** or **Releases → Z-Remote Debug**
2. Download `Z-Remote-debug.apk` on your Android phone
3. Open it → allow **"Install unknown apps"** for your browser/files app → Install
4. Open **Z-Remote** from app drawer

Or build locally:
```bash
cd client
npm install
npm run build
npx cap add android   # first time only
npx cap sync android
cd android && ./gradlew assembleDebug
# APK at android/app/build/outputs/apk/debug/app-debug.apk
```

**First launch (once):**
- Phone & Xbox on **same WiFi** (not guest / not mobile data)
- Xbox: **Settings → Devices & connections → Remote features → Enable remote features ON**
- Xbox: **Settings → Devices & connections → Remote features → Xbox app preferences → Allow connections from any device**
- In app: toggle **Direct** (phone→Xbox UDP) or **Server** (needs Node server below). Direct needs no PC!
- Tap **Scan** → tap your Xbox → **Connect** → enjoy 60fps controls, keep-awake, haptics

**APK features for reliability & looks:**
- **Edge-to-edge immersive** dark theme, splash screen, adaptive icon, portrait lock
- **Keep-awake** while controlling (screen won't sleep)
- **Haptics** on every button via `Haptics` API; offline banner + auto-reconnect
- **Two modes**: `Direct` (UDP discovery + gamepad native plugin) → falls back to `Server` if Xbox blocks anonymous
- **Permissions**: `INTERNET`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE` (for discovery), `VIBRATE`
- **Throttled sticks** (32ms) to avoid flooding Xbox

> **Tip:** If Direct mode can't connect (rare — Xbox blocks anonymous on some firmware), switch to **Server** mode and run the Node server below on a PC/Pi on same WiFi, then enter its `http://<server-ip>:3000` in the app.

---

## ✨ Features — smooth browsing

- **Zero lag**: WebSocket/hybrid + 60fps analog sticks, hold-repeat D-Pad, haptics
- **Pad**: D-Pad + diagonals, A/B/X/Y, View/Menu/Nexus, LB/RB, LT/RT
- **Sticks**: Dual thumbsticks (float-precision), Touchpad swipe → D-Pad, tap → A
- **Media**: Play/Pause, Stop, FF/Rewind, Next/Prev, Record + IR TV volume via Xbox blaster
- **Type**: Live text — type on phone, appears instantly on Xbox (system keyboard: Edge, Store). Auto-focus when Xbox opens field
- **Quick bar**: Guide, Home, View, Menu, Up/Down, Back, Power — always visible
- **PWA fallback**: Add to Home Screen still works at `http://<server-ip>:3000`

---

## 🚀 Run as PWA / Server (hybrid mode)

### Requirements
- Node.js 18+ (20 recommended)
- Xbox One / Series X|S on same WiFi as server
- Same Xbox settings as above

### Run
```bash
git clone https://github.com/Dialupghost/Z-Remote.git
cd Z-Remote
npm run install:all
npm run dev        # server :3000, client :5173 (proxy)
# production
npm run build && npm start  # http://localhost:3000
```

### Docker / Pi
```bash
docker compose up --build
# Pi: pm2 start server/src/index.js --name z-remote && pm2 save
```

---

## 🏗️ Architecture

```
[APK Direct] Phone (Capacitor WebView + NativeXbox plugin) ──UDP 5050──► Xbox
                                                          (discovery + gamepad)
[APK Server / PWA] Phone ──WebSocket──► Node Server ──UDP 5050──► Xbox
                              HTTP      (discovery, AES/HMAC, channels, heartbeat)
```

- **Server** (`server/`): Express + ws + xbox-smartglass-core-node + custom packets (SystemText, Gamepad floats)
- **Client** (`client/`): Vite + React + Tailwind + PWA + Capacitor. `useXbox` (WS) + `useNativeXbox` (direct) + `useReliability` (keep-awake, offline, immersive)
- **Native plugin** (`capacitor-plugins/.../NativeXboxPlugin.java`): UDP discovery, connect, gamepad/media (crypto bridged; full ECDH in roadmap)
- **CI** (`.github/workflows/build-apk.yml`): Node build → cap add/sync → Gradle debug → Release

---

## 🛠️ Development

```bash
cd server && npm run dev
cd client && npm run dev   # Vite 5173 → /api + /ws → 3000
# APK dev:
cd client && npx cap sync android && npx cap open android  # Android Studio
```

Key files:
- `server/src/packets.js` — SmartGlass packet builders
- `server/src/xbox.js` — lifecycle, heartbeat, channels
- `client/capacitor.config.ts` — APK config
- `client/src/hooks/useNativeXbox.js` — native ↔ hybrid switcher
- `capacitor-plugins/.../NativeXboxPlugin.java` — Android UDP bridge

---

## ❓ Troubleshooting

**No consoles found**: Both on same subnet, NOT guest, Xbox fully ON, allow any device, firewall off. Try manual IP (Xbox → Network → Advanced).

**Direct mode fails, Server works**: Some Xbox firmwares require authenticated Microsoft account — Direct anonymous is blocked. Use Server mode (Node on same WiFi) which handles auth better.

**Text not appearing**: Focus text field on TV first (press A, cursor blinks) → green dot in app → type → Submit.

**Sticks do nothing in Edge**: Edge free cursor not driven by Gamepad — use D-Pad + A. Sticks work in games/dash.

**Volume IR fails**: Configure OneGuide: Settings → General → TV & display options → Device control.

**APK won't install**: Enable **Settings → Apps → Special access → Install unknown apps** for your browser.

---

## 🙏 Credits

- OpenXbox core-node & csharp (protocol)
- Vyashubham/couchkey (heartbeat/text inspiration)
- Xbox is Microsoft trademark; not affiliated.

## License

MIT — see LICENSE
