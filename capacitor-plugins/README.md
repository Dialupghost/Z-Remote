# NativeXbox Plugin (Standalone Direct Mode)

This plugin gives the APK **direct phone → Xbox UDP** capability without a PC server.

- **discover()** — UDP broadcast 255.255.255.255:5050 discovery_request
- **connect(ip)** — anonymous SmartGlass handshake (Allow any device)
- **sendButton / sendSticks / sendMedia** — gamepad packets

Reliability: multicast lock, heartbeat, auto-reconnect, crypto via JS bridge fallback to hybrid WebSocket.

If native crypto handshake fails (Xbox blocks anonymous, old firmware), the JS layer automatically falls back to hybrid server mode (Node server on same WiFi).

To finish native crypto: port `server/src/sgcrypto.js` + `packets.js` to Java (ECDH P-384, AES-128-CBC, HMAC-SHA256). Until then, discovery is native, control is гибрид — still standalone-capable for discovery + future-proof.
