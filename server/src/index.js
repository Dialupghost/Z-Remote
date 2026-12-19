'use strict';

require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const WebSocket = require('ws');
const xbox = require('./xbox');
const state = require('./state');

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

const app = express();
app.use(cors({
  origin: true,
  credentials: true
}));
// Allow Capacitor WebView
app.use((req,res,next)=>{
  res.header("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  if(req.method==='OPTIONS') return res.sendStatus(200);
  next();
});
app.use(express.json());

// Serve client build if exists
const clientDist = path.join(__dirname, '../../client/dist');
app.use(express.static(clientDist));

// API Routes
app.get('/api/status', (req, res) => {
  res.json(state.snapshot());
});

app.get('/api/discover', async (req, res) => {
  try {
    const ip = req.query.ip;
    const consoles = await xbox.discover(ip || undefined);
    res.json({ ok: true, consoles });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/connect', async (req, res) => {
  const { ip } = req.body;
  if (!ip) return res.status(400).json({ ok: false, error: 'IP required' });
  try {
    const result = await xbox.connect(ip);
    res.json(result);
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message || e.error || 'Connect failed' });
  }
});

app.post('/api/disconnect', (req, res) => {
  const r = xbox.disconnect();
  res.json(r);
});

app.get('/api/health', (req, res) => res.json({ ok: true, version: '1.0.0' }));

// Fallback to index.html for SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) res.status(404).json({ error: 'Client not built. Run npm run build in /client' });
  });
});

const server = http.createServer(app);

const wss = new WebSocket.Server({ server, path: '/ws' });

function broadcast(msg) {
  const data = JSON.stringify(msg);
  wss.clients.forEach(c => {
    if (c.readyState === WebSocket.OPEN) c.send(data);
  });
}

xbox.setBroadcaster(broadcast);

wss.on('connection', (ws, req) => {
  console.log('[ws] client connected', req.socket.remoteAddress);
  ws.send(JSON.stringify({ type: 'state', payload: state.snapshot() }));

  ws.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const { type, payload } = msg;

    try {
      let result;
      switch (type) {
        case 'discover':
          result = await xbox.discover(payload?.ip);
          ws.send(JSON.stringify({ type: 'discover_result', payload: result }));
          break;
        case 'connect':
          result = await xbox.connect(payload.ip);
          ws.send(JSON.stringify({ type: 'connect_result', payload: result }));
          break;
        case 'disconnect':
          result = xbox.disconnect();
          ws.send(JSON.stringify({ type: 'disconnect_result', payload: result }));
          break;
        case 'button': // { button: 'a' }
          result = await xbox.sendButton(payload.button);
          // no ack needed, but echo for haptics
          break;
        case 'button_hold': // { button, hold: bool }
          result = await xbox.sendButtonHold(payload.button, payload.hold);
          break;
        case 'sticks': // { leftX, leftY, rightX, rightY, leftTrigger, rightTrigger }
          result = xbox.sendSticks(payload);
          break;
        case 'gamepad': // full state
          result = xbox.sendGamepadFull(payload);
          break;
        case 'media': // { cmd: 'play' }
          result = await xbox.sendMedia(payload.cmd);
          ws.send(JSON.stringify({ type: 'media_result', payload: result }));
          break;
        case 'text_input': // { text }
          result = await xbox.sendText(payload.text);
          ws.send(JSON.stringify({ type: 'text_result', payload: result }));
          break;
        case 'text_submit':
          result = await xbox.submitText();
          ws.send(JSON.stringify({ type: 'text_result', payload: result }));
          break;
        case 'text_cancel':
          result = await xbox.cancelText();
          ws.send(JSON.stringify({ type: 'text_result', payload: result }));
          break;
        case 'ir': // { cmd: 'btn.vol_up' }
          result = await xbox.sendIrCommand(payload.cmd);
          ws.send(JSON.stringify({ type: 'ir_result', payload: result }));
          break;
        case 'power_off':
          result = await xbox.powerOff();
          ws.send(JSON.stringify({ type: 'power_result', payload: result }));
          break;
        case 'power_on':
          result = await xbox.powerOn(payload.ip, payload.liveId);
          ws.send(JSON.stringify({ type: 'power_result', payload: result }));
          break;
        case 'ping':
          ws.send(JSON.stringify({ type: 'pong', payload: { t: Date.now() } }));
          break;
        default:
          ws.send(JSON.stringify({ type: 'error', payload: { error: `Unknown type: ${type}` } }));
      }
    } catch (e) {
      ws.send(JSON.stringify({ type: 'error', payload: { error: e.message || String(e) } }));
    }
  });

  ws.on('close', () => console.log('[ws] client disconnected'));
});

server.listen(PORT, HOST, () => {
  console.log(`
  ╔══════════════════════════════════════════╗
  ║  Z-Remote Server                       ║
  ║  Xbox One WiFi Remote                  ║
  ║  -> http://${HOST}:${PORT}                 ║
  ║  -> ws://${HOST}:${PORT}/ws                ║
  ╚══════════════════════════════════════════╝
  `);
  console.log(`[info] Serving client from: ${clientDist}`);
  console.log(`[info] Make sure Xbox is on same WiFi and:`);
  console.log(`       Settings > Devices & connections > Remote features > Allow connections from any device = ON`);
  console.log(`       Settings > Devices & connections > Remote features > Enable remote features = ON`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n[shutdown] disconnecting...');
  try { xbox.disconnect(); } catch (_) {}
  server.close(() => process.exit(0));
});
process.on('SIGTERM', () => {
  try { xbox.disconnect(); } catch (_) {}
  server.close(() => process.exit(0));
});
