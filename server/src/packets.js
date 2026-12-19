'use strict';

const PacketStructure = require('xbox-smartglass-core-node/src/packet/structure');

const FLAG_SYSTEM_TEXT_INPUT = Buffer.from('af2c', 'hex');
const FLAG_SYSTEM_TEXT_ACK = Buffer.from('af34', 'hex');
const FLAG_SYSTEM_TEXT_DONE = Buffer.from('af35', 'hex');
const FLAG_GAMEPAD_ACKED = Buffer.from('af0a', 'hex');
const FLAG_GAMEPAD = Buffer.from('8f0a', 'hex');
const FLAG_ACK = Buffer.from('8001', 'hex');
const FLAG_ACK_NEEDS_ACK = Buffer.from('a001', 'hex');
const CORE_CHANNEL = Buffer.alloc(8);
const FLAG_TOUCH = Buffer.from('8f2e', 'hex');
const FLAG_TOUCH_ACKED = Buffer.from('af2e', 'hex');

const PACKET_TYPE_MESSAGE = Buffer.from('d00d', 'hex');
const BLOCK_SIZE = 16;

function encodeSGString(text) {
  const bytes = Buffer.from(text, 'utf8');
  if (bytes.length > 0xffff) throw new RangeError('SmartGlass string too long');
  const len = Buffer.alloc(2);
  len.writeUInt16BE(bytes.length);
  return Buffer.concat([len, bytes, Buffer.from([0])]);
}

function padTo16(buf) {
  const remainder = buf.length % BLOCK_SIZE;
  if (remainder === 0) return buf;
  const padLen = BLOCK_SIZE - remainder;
  return Buffer.concat([buf, Buffer.alloc(padLen, padLen)]);
}

function seal({ xbox, channelId }, flags, payloadBuf) {
  const header = PacketStructure();
  header.writeBytes(PACKET_TYPE_MESSAGE);
  header.writeUInt16(payloadBuf.length);
  header.writeUInt32(xbox._request_num);
  header.writeUInt32(xbox._target_participant_id);
  header.writeUInt32(xbox._source_participant_id);
  header.writeBytes(flags);
  header.writeBytes(Buffer.from(channelId));
  const headerBuf = header.toBuffer();

  const iv = xbox._crypto._encrypt(headerBuf.subarray(0, BLOCK_SIZE), xbox._crypto.getIv());
  const encrypted = xbox._crypto._encrypt(padTo16(payloadBuf), xbox._crypto.getEncryptionKey(), iv);
  const unsigned = Buffer.concat([headerBuf, encrypted]);
  return Buffer.concat([unsigned, Buffer.from(xbox._crypto._sign(unsigned))]);
}

function buildTextInputPacket({ xbox, channelId, text, sessionId, baseVersion, submittedVersion }) {
  const payload = PacketStructure();
  payload.writeUInt32(sessionId);
  payload.writeUInt32(baseVersion);
  payload.writeUInt32(submittedVersion);
  payload.writeUInt32(Buffer.byteLength(text, 'utf8'));
  payload.writeInt32(-1);
  payload.writeInt32(-1);
  payload.writeUInt16(0);
  payload.writeUInt32(0);
  payload.writeBytes(encodeSGString(text));
  return seal({ xbox, channelId }, FLAG_SYSTEM_TEXT_INPUT, payload.toBuffer());
}

function buildTextAckPacket({ xbox, channelId, sessionId, versionAck }) {
  const payload = PacketStructure();
  payload.writeUInt32(sessionId);
  payload.writeUInt32(versionAck);
  return seal({ xbox, channelId }, FLAG_SYSTEM_TEXT_ACK, payload.toBuffer());
}

function buildTextDonePacket({ xbox, channelId, sessionId, version, result }) {
  const payload = PacketStructure();
  payload.writeUInt32(sessionId);
  payload.writeUInt32(version);
  payload.writeUInt32(0);
  payload.writeUInt32(result);
  return seal({ xbox, channelId }, FLAG_SYSTEM_TEXT_DONE, payload.toBuffer());
}

function buildAckPacket({ xbox, lowWatermark, processed = [], needAck = false }) {
  const payload = PacketStructure();
  payload.writeUInt32(lowWatermark);
  payload.writeUInt32(processed.length);
  for (const id of processed) payload.writeUInt32(id);
  payload.writeUInt32(0);
  return seal({ xbox, channelId: CORE_CHANNEL }, needAck ? FLAG_ACK_NEEDS_ACK : FLAG_ACK, payload.toBuffer());
}

function gamepadTimestamp(ms) {
  return Buffer.from(`000${Math.floor(ms).toString()}`, 'hex');
}

const clamp = (v, lo, hi) => v === undefined || Number.isNaN(v) ? 0 : Math.min(hi, Math.max(lo, v));

function buildGamepadPacket({ xbox, channelId, buttons, needAck = true, now, analog = {} }) {
  const payload = PacketStructure();
  payload.writeBytes(gamepadTimestamp(now ?? Date.now()));
  payload.writeUInt16(buttons);
  const floats = Buffer.alloc(24);
  [
    clamp(analog.leftTrigger, 0, 1), clamp(analog.rightTrigger, 0, 1),
    clamp(analog.leftX, -1, 1), clamp(analog.leftY, -1, 1),
    clamp(analog.rightX, -1, 1), clamp(analog.rightY, -1, 1),
  ].forEach((v, i) => floats.writeFloatBE(v, i * 4));
  payload.writeBytes(floats);
  return seal({ xbox, channelId }, needAck === false ? FLAG_GAMEPAD : FLAG_GAMEPAD_ACKED, payload.toBuffer());
}

const TOUCH_ACTION = { down: 1, move: 2, up: 3, cancel: 4 };

function buildTouchPacket({ xbox, channelId, points, timestamp, needAck = false }) {
  const head = Buffer.alloc(6);
  head.writeUInt32BE((timestamp ?? Date.now()) >>> 0, 0);
  head.writeUInt16BE(points.length, 4);
  const body = Buffer.alloc(14 * points.length);
  points.forEach((p, i) => {
    const o = i * 14;
    body.writeUInt32BE(p.id >>> 0, o);
    body.writeUInt16BE(TOUCH_ACTION[p.action], o + 4);
    body.writeUInt32BE(Math.max(0, Math.round(p.x)) >>> 0, o + 6);
    body.writeUInt32BE(Math.max(0, Math.round(p.y)) >>> 0, o + 10);
  });
  return seal({ xbox, channelId }, needAck ? FLAG_TOUCH_ACKED : FLAG_TOUCH, Buffer.concat([head, body]));
}

module.exports = {
  encodeSGString,
  buildTextInputPacket,
  buildTextAckPacket,
  buildTextDonePacket,
  buildAckPacket,
  gamepadTimestamp,
  buildGamepadPacket,
  buildTouchPacket,
  TOUCH_ACTION
};
