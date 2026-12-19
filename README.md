# Z-Remote — Control your Xbox One with your Phone over WiFi

> Complete, smooth controls for browsing apps, Edge, YouTube, Netflix, Store — from your phone. No controller needed.

Z-Remote speaks the Xbox SmartGlass protocol over your local WiFi (UDP 5050) and exposes a buttery-smooth phone PWA.

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Xbox One](https://img.shields.io/badge/Xbox%20One-supported-107C10)
![PWA](https://img.shields.io/badge/PWA-ready-blue)

---

## ✨ Features — built for smooth browsing

- **Zero lag**: WebSocket + 60fps analog sticks, hold-repeat D-Pad, haptics
- **Pad tab**: D-Pad (with diagonals), A/B/X/Y, View/Menu/Nexus, LB/RB, LT/RT triggers
- **Sticks tab**: Dual thumbsticks (float-precision), touchpad swipe → D-Pad, tap → A
- **Media tab**: Play/Pause, Stop, FF/Rewind, Next/Prev, Record + **IR TV volume** via Xbox blaster
- **Type tab**: Live text input — type on phone, appears instantly on Xbox (system keyboard: Edge, Store, sign-in). Auto-focus when Xbox opens a text field.
- **Always-on quick bar**: Guide, Home, View, Menu, Up/Down, Back, Power
- **PWA**: Install to home screen, standalone, works like a native app
- **Auto-discovery**: Finds Xboxes on your subnet, or enter IP manually

> **Smoothness details**: Buttons throttle at ~50ms, release after 100ms; sticks emit continuously while dragging at rAF, with 12% deadzone and cubic easing; D-Pad repeats after 400ms at 120ms; haptics on every press.

---

## 🚀 Quick Start

### Requirements

- Node.js 18+ (20 recommended)
- Xbox One / Series X|S on same WiFi as your server
- Xbox setting: **Settings → Devices & connections → Remote features → Enable remote features = ON**
- Xbox setting: **Settings → Devices & connections → Remote features → Xbox app preferences → Allow connections from any device**

### Run

```bash
git clone https://github.com/Dialupghost/Z-Remote.git
cd Z-Remote

# install all
npm run install:all

# dev (server on :3000, client on :5173 with proxy)
npm run dev

# production
npm run build
npm start
# open http://localhost:3000  (or your server IP from phone: http://<server-ip>:3000)
```

#### Add to phone home screen

1. Open `http://<your-pc-ip>:3000` on your phone (same WiFi)
2. iOS: Share → Add to Home Screen → Add
3. Android: Menu → Install app / Add to home screen

### Docker

```bash
docker build -t z-remote .
docker run -p 3000:3000 --network host z-remote
# or
docker compose up --build
```

### Raspberry Pi

Runs great on a Pi 3/4 on your network as an always-on bridge:

```bash
npm run build
PORT=3000 npm start
# optionally pm2
pm2 start server/src/index.js --name z-remote
pm2 save && pm2 startup
```

---

## 📱 Using it

1. **Connect**: Tap **Scan** — your Xbox appears. Or paste its IP (Settings → General → Network settings → Advanced settings). Tap **Connect**.
2. **Browse**: Use **Pad** tab — D-Pad moves, A selects, B backs. Hold D-Pad to scroll fast. View/Menu for context.
3. **Smooth scroll**: Switch to **Sticks** — drag Left Stick slowly for pixel-precise Edge/YouTube browsing.
4. **Media**: **Media** tab → Play/Pause, seek, Record clip. TV volume if OneGuide configured.
5. **Type**: On Xbox, open a text field (press A in search bar) → green dot appears → type on phone → **Submit**.

### Tips for apps

- **Edge**: D-Pad or Left Stick for cursor, A to click, B to back, keyboard for address bar.
- **YouTube / Netflix**: Open app's on-screen keyboard (press A), then type in **Type** tab.
- **Store / Dashboard**: View = filter, Menu = context menu, Nexus = Guide overlay.

---

## 🏗️ Architecture

```
Phone (PWA) ──WebSocket──► Node Server ──UDP 5050 SmartGlass──► Xbox One
               HTTP API        ├─ discovery (broadcast)
                               ├─ ECDH handshake + AES/HMAC
                               ├─ SystemInput (gamepad), SystemMedia, SystemText, TvRemote
                               ├─ Manual channel open (Series X workaround)
                               └─ Heartbeat (30s timeout, keep-alive)
```

- **Server** (`server/`): Express + `ws` + `xbox-smartglass-core-node` + custom `packets.js` (SystemTextInput/Ack/Done, Gamepad with floats, Touch, Ack). Works headless, no Microsoft account.
- **Client** (`client/`): Vite + React + Tailwind, PWA, mobile-first. No native build needed.

---

## ⚙️ Configuration

| Env | Default | Description |
|-----|---------|-------------|
| `PORT` | `3000` | HTTP + WS port |

More tunables in `server/src/xbox.js`: button hold 100ms, min interval 50ms, heartbeat 30s, keep-alive after 3s.

---

## 🛠️ Development

```bash
cd server && npm run dev   # nodemon
cd client && npm run dev   # Vite 5173 → proxies /api + /ws to 3000
```

- `server/src/packets.js` — packet builders (port of couchkey/openxbox logic)
- `server/src/xbox.js` — SmartGlass lifecycle, input, text
- `server/src/heartbeat.js` — lenient heartbeat replacing library's 8s timeout
- `server/src/channels.js` — manual StartChannelRequest for Series X
- `client/src/App.jsx` — all UI tabs
- `client/src/components/*` — DPad, Joystick, FaceButtons, Touchpad, etc.

---

## ❓ Troubleshooting

**No consoles found**: Xbox must be fully ON (not Instant-On standby), same subnet, allow any device. Test: ping Xbox IP from server. Disable AP isolation / guest network on router.

**Connect timeout**: Xbox blocking anonymous. Check **Allow connections from any device**. Restart Xbox + server. Try manual IP discovery: `http://server:3000/api/discover?ip=192.168.x.x`.

**Text not appearing**: Text field must be focused on TV (blinking cursor). Press A on Xbox search bar first, then type on phone. System keyboard only (Edge, Store) is instant; app keyboards (YouTube) may need per-character delay.

**Sticks do nothing in browser**: Xbox Edge's free cursor isn't driven by SmartGlass sticks (verified on Series X). Use D-Pad + A for Edge browsing; sticks work in games and some dashboards. Z-Remote maps Touchpad swipes to D-Pad for smoothness.

**Volume IR fails**: Configure OneGuide: **Settings → General → TV & display options → Device control**.

---

## 🙏 Credits

- [OpenXbox/xbox-smartglass-core-node](https://github.com/OpenXbox/xbox-smartglass-core-node) — Node SmartGlass library
- [OpenXbox/xbox-smartglass-csharp](https://github.com/OpenXbox/xbox-smartglass-csharp) — protocol reference (text channel)
- [Vyashubham/couchkey](https://github.com/Vyashubham/couchkey) — inspiration for text & heartbeat fixes
- Xbox is a trademark of Microsoft. This project is not affiliated with or endorsed by Microsoft.

## License

MIT
