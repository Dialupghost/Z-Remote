'use strict';

function installHeartbeat(sgClient, { timeoutSec, keepAliveAfterSec, keepAliveIntervalSec, onKeepAliveError, onTimeout }) {
  let lastReceived = Date.now();
  let keepAliveTimer = null;
  let timeoutTimer = null;

  // Wrap the original _on_ handlers to update lastReceived
  const originalEmit = sgClient._events.emit.bind(sgClient._events);
  sgClient._events.emit = function (eventName, ...args) {
    if (eventName.startsWith('_on_') && eventName !== '_on_timeout') {
      lastReceived = Date.now();
    }
    return originalEmit(eventName, ...args);
  };

  // Also patch the internal sgcrypto? Just monitor via events
  const { buildAckPacket } = require('./packets');

  function sendKeepAlive() {
    try {
      if (!sgClient._console) return;
      const xbox = sgClient._console;
      xbox.get_requestnum();
      // Use last sequence number received from Xbox if available
      const lowWatermark = xbox._sequence_num || 0;
      const pkt = buildAckPacket({ xbox, lowWatermark: lowWatermark, needAck: true });
      sgClient._send(pkt);
    } catch (e) {
      if (onKeepAliveError) onKeepAliveError(e);
    }
  }

  function schedule() {
    clearInterval(keepAliveTimer);
    clearInterval(timeoutTimer);

    keepAliveTimer = setInterval(() => {
      const silentSec = (Date.now() - lastReceived) / 1000;
      if (silentSec >= keepAliveAfterSec) {
        sendKeepAlive();
      }
    }, keepAliveIntervalSec * 1000);

    timeoutTimer = setInterval(() => {
      const silentSec = (Date.now() - lastReceived) / 1000;
      if (silentSec >= timeoutSec) {
        clearInterval(keepAliveTimer);
        clearInterval(timeoutTimer);
        if (onTimeout) onTimeout(Math.round(silentSec));
      }
    }, 1000);
  }

  schedule();

  // Clean up heartbeat on disconnect
  const originalClose = sgClient._closeClient.bind(sgClient);
  sgClient._closeClient = function () {
    clearInterval(keepAliveTimer);
    clearInterval(timeoutTimer);
    return originalClose();
  };

  return () => {
    clearInterval(keepAliveTimer);
    clearInterval(timeoutTimer);
  };
}

module.exports = { installHeartbeat };
