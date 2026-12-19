'use strict';

const Smartglass = require('xbox-smartglass-core-node');
const SystemInputChannel = require('xbox-smartglass-core-node/src/channels/systeminput');
const SystemMediaChannel = require('xbox-smartglass-core-node/src/channels/systemmedia');
const state = require('./state');
const { forceOpenChannelsFor } = require('./channels');
const { installHeartbeat } = require('./heartbeat');
const { buildGamepadPacket, buildTextInputPacket, buildTextAckPacket, buildTextDonePacket, buildTouchPacket } = require('./packets');

const BUTTON_MASKS = {
  a: 16,
  b: 32,
  x: 64,
  y: 128,
  up: 256,
  down: 512,
  left: 1024,
  right: 2048,
  nexus: 2,
  view: 4,
  menu: 8,
  // Extended for shoulder buttons if Xbox supports via gamepad bits
  lb: 0x100, // placeholder - actually may be different bits, but we use separate channel
  rb: 0x200,
  ls: 0x400,
  rs: 0x800,
};

// Analog state held for continuous stick updates
let heldMask = 0;
let analog = { leftX: 0, leftY: 0, rightX: 0, rightY: 0, leftTrigger: 0, rightTrigger: 0 };
let broadcast = () => {};

function setBroadcaster(fn) { broadcast = fn; }

function notify() {
  broadcast({ type: 'state', payload: state.snapshot() });
}

function inputChannel() {
  const mgr = state.sgClient && state.sgClient.getManager('system_input');
  const cm = mgr && mgr._channel_manager;
  if (!cm || !cm.getStatus()) return null;
  return cm.getChannel();
}

function sendCurrentState(channelId) {
  const xbox = state.sgClient._console;
  xbox.get_requestnum();
  const pkt = buildGamepadPacket({ xbox, channelId, buttons: heldMask, needAck: false, analog });
  state.sgClient._send(pkt);
}

// Setup text listeners for this client generation
function setupTextListeners() {
  if (!state.sgClient) return;

  // Parse helpers
  function parseTextConfiguration(buf) {
    if (!buf || buf.length < 4) return null;
    const out = { text_session_id: buf.readUInt32BE(0) };
    if (buf.length >= 8) out.text_buffer_version = buf.readUInt32BE(4);
    if (buf.length >= 12) out.text_options = buf.readUInt32BE(8);
    if (buf.length >= 16) out.input_scope = buf.readUInt32BE(12);
    if (buf.length >= 20) out.max_text_length = buf.readInt32BE(16);
    return out;
  }
  function parseSystemTextInput(buf) {
    if (!buf || buf.length < 28) return null;
    return {
      text_session_id: buf.readUInt32BE(0),
      base_version: buf.readUInt32BE(4),
      submitted_version: buf.readUInt32BE(8),
      total_text_bytelength: buf.readUInt32BE(12),
      selection_start: buf.readInt32BE(16),
      selection_length: buf.readInt32BE(20),
      flags: buf.readUInt16BE(24),
    };
  }
  function parseSystemTextAck(buf) {
    if (!buf || buf.length < 8) return null;
    return {
      text_session_id: buf.readUInt32BE(0),
      text_version_ack: buf.readUInt32BE(4),
    };
  }
  function sendAck(sessionId, versionAck) {
    if (!state.sgClient || !state.textChannelId) return;
    try {
      const xbox = state.sgClient._console;
      xbox.get_requestnum();
      const ack = buildTextAckPacket({ xbox, channelId: state.textChannelId, sessionId, versionAck });
      state.sgClient._send(ack);
    } catch (_) {}
  }

  state.sgClient._events.on('_on_systemtextconfiguration', (msg) => {
    try {
      const raw = msg.packet_decoded?.decrypted_payload;
      const parsed = parseTextConfiguration(raw);
      console.log('[text] SystemTextConfiguration', parsed);
      state.textSessionActive = true;
      if (parsed && parsed.text_session_id !== undefined) state.textSessionId = parsed.text_session_id;
      state.textVersion = 0;
      state.currentText = '';
      broadcast({ type: 'text_session', payload: { active: true, sessionId: state.textSessionId } });
      notify();
    } catch (e) {
      console.warn('[text] config parse error', e.message);
      state.textSessionActive = true;
      state.textVersion = 0;
      state.currentText = '';
      broadcast({ type: 'text_session', payload: { active: true } });
    }
  });

  state.sgClient._events.on('_on_systemtextinput', (msg) => {
    const buf = msg.packet_decoded?.decrypted_payload;
    const parsed = parseSystemTextInput(buf);
    console.log('[text] Xbox SystemTextInput', parsed);
    if (!parsed) return;
    state.textSessionId = parsed.text_session_id;
    state.textVersion = parsed.submitted_version;
    sendAck(parsed.text_session_id, parsed.submitted_version);
    notify();
  });

  state.sgClient._events.on('_on_systemtextack', (msg) => {
    const buf = msg.packet_decoded?.decrypted_payload;
    const parsed = parseSystemTextAck(buf);
    console.log('[text] SystemTextAcknowledge', parsed);
    if (!parsed) return;
    if (parsed.text_version_ack > state.textVersion) state.textVersion = parsed.text_version_ack;
  });

  // Listen for active app via console_status
  state.sgClient._events.on('_on_console_status', (msg) => {
    try {
      const apps = msg.packet_decoded?.protected_payload?.apps;
      if (apps && apps.length) {
        state.activeApp = apps[0];
        broadcast({ type: 'active_app', payload: state.activeApp });
        notify();
      }
    } catch (_) {}
  });
}

async function discover(ip) {
  state.connectionStatus = 'discovering';
  state.lastError = null;
  notify();
  const client = Smartglass();
  try {
    const consoles = await client.discovery(ip || undefined);
    console.log(`[discover] found ${consoles.length}`);
    return consoles.map(c => ({
      address: c.remote.address,
      port: c.remote.port,
      name: c.message.name,
      uuid: c.message.uuid,
      liveid: c.message.liveid,
      certificate: c.message.certificate ? true : false
    }));
  } catch (e) {
    state.lastError = e.message;
    notify();
    throw e;
  } finally {
    state.connectionStatus = state.sgClient ? 'connected' : 'disconnected';
    notify();
  }
}

function tearDown() {
  if (state.channelCheckInterval) {
    clearInterval(state.channelCheckInterval);
    state.channelCheckInterval = null;
  }
  if (state.sgClient) {
    try { state.sgClient.disconnect(); } catch (_) {}
    state.sgClient = null;
  }
  heldMask = 0;
  analog = { leftX: 0, leftY: 0, rightX: 0, rightY: 0, leftTrigger: 0, rightTrigger: 0 };
}

let reconnectTimer = null;
function scheduleReconnect(ip) {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    console.log('[reconnect] trying', ip);
    connect(ip).catch(() => scheduleReconnect(ip));
  }, 5000);
}

async function connect(ip) {
  state.connectionGeneration += 1;
  const myGen = state.connectionGeneration;

  tearDown();
  state.connectionStatus = 'connecting';
  state.lastError = null;
  state.inputReady = false;
  state.textChannelOpen = false;
  state.textChannelId = null;
  state.textSessionActive = false;
  state.textVersion = 0;
  state.currentText = '';
  state.connectedConsole = { ip };
  notify();

  console.log(`[connect] gen:${myGen} -> ${ip}`);

  const sgClient = Smartglass();
  state.sgClient = sgClient;

  // instrument events for logging
  const origEmit = sgClient._events.emit.bind(sgClient._events);
  sgClient._events.emit = function (ev, ...args) {
    if (ev !== 'newListener' && ev !== 'receive') {
      // console.log('[event]', ev);
    }
    return origEmit(ev, ...args);
  };

  sgClient.addManager('system_input', SystemInputChannel());
  sgClient.addManager('system_media', SystemMediaChannel());

  try {
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('Connect timeout - Xbox did not reply within 10s. Check: Xbox on? Same WiFi? Allow any device enabled?')), 10000));
    await Promise.race([sgClient.connect(ip), timeout]);
  } catch (err) {
    if (myGen === state.connectionGeneration) {
      try { sgClient._closeClient(); } catch (_) {}
    }
    state.connectionStatus = 'disconnected';
    state.lastError = err.message || err.error || 'Connection failed';
    state.inputReady = false;
    notify();
    broadcast({ type: 'error', payload: state.lastError });
    throw err;
  }

  state.connectionStatus = 'connected';
  state.lastError = null;
  state.connectedConsole = { ip, name: null };
  console.log('[connect] connected, isConnected:', sgClient.isConnected());

  // heartbeat
  installHeartbeat(sgClient, {
    timeoutSec: 30,
    keepAliveAfterSec: 3,
    keepAliveIntervalSec: 2,
    onKeepAliveError: e => console.warn('[heartbeat] keepalive failed', e?.message),
    onTimeout: (silent) => {
      if (myGen !== state.connectionGeneration) return;
      console.error(`[heartbeat] timeout ${silent}s`);
      state.connectionStatus = 'disconnected';
      state.inputReady = false;
      notify();
      broadcast({ type: 'disconnected', payload: { reason: 'heartbeat timeout' } });
      scheduleReconnect(ip);
    }
  });

  setupTextListeners();

  // open channels (Series X workaround)
  setTimeout(() => {
    forceOpenChannelsFor(sgClient, state);
    notify();
  }, 500);

  // Channel readiness monitor
  let checks = 0;
  state.channelCheckInterval = setInterval(() => {
    if (myGen !== state.connectionGeneration) {
      clearInterval(state.channelCheckInterval);
      return;
    }
    checks++;
    const status = state.getChannelStatus();
    const allReady = Object.values(status).every(c => c.status === true) || status.input?.status;
    // For Z-Remote, input is critical; media/text optional
    if (allReady && !state.inputReady) {
      state.inputReady = true;
      console.log('[channels] ready', status);
      notify();
      broadcast({ type: 'ready', payload: status });
    }
    if (checks >= 20) {
      clearInterval(state.channelCheckInterval);
      state.channelCheckInterval = null;
      if (!state.inputReady && status.input?.status) {
        state.inputReady = true;
        notify();
      }
    }
    // still notify for UI progress
    if (checks % 2 === 0) notify();
  }, 1000);

  // legacy timeout listener safety net
  sgClient._events.on('_on_timeout', () => {
    if (myGen !== state.connectionGeneration) return;
    console.error('[timeout] _on_timeout');
    state.connectionStatus = 'disconnected';
    state.inputReady = false;
    notify();
    broadcast({ type: 'disconnected', payload: { reason: 'timeout' } });
    scheduleReconnect(ip);
  });

  // app status updates
  sgClient._events.on('_on_console_status', () => {
    // already handled in setupTextListeners, but ensure notify
    notify();
  });

  notify();
  broadcast({ type: 'connected', payload: { ip } });

  // Discovery name fetch if possible
  try {
    const d = await sgClient.discovery(ip);
    if (d[0]?.message?.name) {
      state.connectedConsole.name = d[0].message.name;
      notify();
    }
  } catch (_) {}

  return { ok: true, ip };
}

function disconnect() {
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (state.channelCheckInterval) { clearInterval(state.channelCheckInterval); state.channelCheckInterval = null; }
  if (state.sgClient) {
    try { state.sgClient.disconnect(); } catch (_) {}
  }
  state.connectionStatus = 'disconnected';
  state.inputReady = false;
  state.connectedConsole = null;
  state.sgClient = null;
  state.textChannelOpen = false;
  state.textChannelId = null;
  state.textSessionActive = false;
  state.textVersion = 0;
  state.currentText = '';
  heldMask = 0;
  analog = { leftX: 0, leftY: 0, rightX: 0, rightY: 0, leftTrigger: 0, rightTrigger: 0 };
  notify();
  broadcast({ type: 'disconnected', payload: {} });
  return { ok: true };
}

async function sendButton(button) {
  if (!state.sgClient) return { ok: false, error: 'Not connected' };
  const mask = BUTTON_MASKS[button];
  if (mask === undefined) return { ok: false, error: `Unknown button: ${button}` };
  const channelId = inputChannel();
  if (!channelId) return { ok: false, error: 'Input channel not ready' };

  // throttle
  const minInterval = 50; // smooth for phone
  const wait = minInterval - (Date.now() - state.lastButtonTime);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  state.lastButtonTime = Date.now();

  heldMask |= mask;
  sendCurrentState(channelId);
  await new Promise(r => setTimeout(r, 100));
  heldMask &= ~mask;
  const ch2 = inputChannel();
  if (ch2) sendCurrentState(ch2);

  return { ok: true, button };
}

async function sendButtonHold(button, hold = true) {
  if (!state.sgClient) return { ok: false, error: 'Not connected' };
  const mask = BUTTON_MASKS[button];
  if (mask === undefined) return { ok: false, error: `Unknown button: ${button}` };
  const channelId = inputChannel();
  if (!channelId) return { ok: false, error: 'Input channel not ready' };
  if (hold) heldMask |= mask;
  else heldMask &= ~mask;
  sendCurrentState(channelId);
  return { ok: true, button, held: hold };
}

function sendSticks(next) {
  if (!state.sgClient) return { ok: false, error: 'Not connected' };
  const channelId = inputChannel();
  if (!channelId) return { ok: false, error: 'Input channel not ready' };
  analog = { ...analog, ...next };
  sendCurrentState(channelId);
  return { ok: true };
}

function sendGamepadFull({ buttons = 0, analog: a = {} }) {
  if (!state.sgClient) return { ok: false, error: 'Not connected' };
  const channelId = inputChannel();
  if (!channelId) return { ok: false, error: 'Input channel not ready' };
  heldMask = buttons;
  analog = { ...analog, ...a };
  sendCurrentState(channelId);
  return { ok: true };
}

async function sendMedia(cmd) {
  if (!state.sgClient) return { ok: false, error: 'Not connected' };
  try {
    await state.sgClient.getManager('system_media').sendCommand(cmd);
    return { ok: true, cmd };
  } catch (e) {
    return { ok: false, error: e.error || e.message || 'Media command failed' };
  }
}

async function sendText(text) {
  if (!state.sgClient || !state.textChannelOpen) {
    return { ok: false, error: 'Text channel not open. Open a text field on Xbox first (search bar, Edge address bar).' };
  }
  try {
    const xbox = state.sgClient._console;
    const channelId = state.textChannelId;
    const sessionId = state.textSessionId;
    const baseVersion = state.textVersion;
    const submittedVersion = baseVersion + 1;

    xbox.get_requestnum();
    const pkt = buildTextInputPacket({ xbox, channelId, text, sessionId, baseVersion, submittedVersion });
    state.sgClient._send(pkt);
    state.textVersion = submittedVersion;
    state.currentText = text;
    notify();
    return { ok: true, text };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function submitText() {
  if (!state.sgClient || !state.textChannelOpen) return { ok: false, error: 'Text channel not open' };
  try {
    state.sgClient._console.get_requestnum();
    const pkt = buildTextDonePacket({
      xbox: state.sgClient._console,
      channelId: state.textChannelId,
      sessionId: state.textSessionId,
      version: state.textVersion,
      result: 0
    });
    state.sgClient._send(pkt);
    state.textSessionActive = false;
    broadcast({ type: 'text_session', payload: { active: false } });
    notify();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function cancelText() {
  if (!state.sgClient || !state.textChannelOpen) return { ok: false, error: 'Text channel not open' };
  try {
    state.sgClient._console.get_requestnum();
    const pkt = buildTextDonePacket({
      xbox: state.sgClient._console,
      channelId: state.textChannelId,
      sessionId: state.textSessionId,
      version: state.textVersion,
      result: 1
    });
    state.sgClient._send(pkt);
    state.textSessionActive = false;
    state.currentText = '';
    broadcast({ type: 'text_session', payload: { active: false } });
    notify();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function powerOff() {
  if (!state.sgClient) return { ok: false, error: 'Not connected' };
  try {
    await state.sgClient.powerOff();
    disconnect();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function powerOn(ip, liveId) {
  if (!liveId) return { ok: false, error: 'Live ID required for Wake-on-LAN. Find it in Xbox Settings > General > Network settings > Advanced settings.' };
  const client = Smartglass();
  try {
    await client.powerOn({ ip, live_id: liveId, tries: 5 });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message || 'Power on failed' };
  }
}

async function sendIrCommand(cmd) {
  if (!state.sgClient) return { ok: false, error: 'Not connected' };
  try {
    const mgr = state.sgClient.getManager('tv_remote');
    if (!mgr) return { ok: false, error: 'TV remote not available - configure OneGuide on Xbox' };
    await mgr.sendIrCommand(cmd);
    return { ok: true, cmd };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

module.exports = {
  BUTTON_MASKS,
  discover,
  connect,
  disconnect,
  sendButton,
  sendButtonHold,
  sendSticks,
  sendGamepadFull,
  sendMedia,
  sendText,
  submitText,
  cancelText,
  powerOff,
  powerOn,
  sendIrCommand,
  setBroadcaster
};
