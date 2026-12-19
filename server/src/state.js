'use strict';

module.exports = {
  sgClient: null,
  connectionStatus: 'disconnected', // disconnected | discovering | connecting | connected
  connectedConsole: null, // { ip, name }
  lastError: null,
  inputReady: false,
  channelIds: {}, // input, media, text
  textChannelOpen: false,
  textChannelId: null,
  textSessionId: 0,
  textSessionActive: false,
  textVersion: 0,
  currentText: '',
  lastButtonTime: 0,
  reconnectTimer: null,
  channelCheckInterval: null,
  connectionGeneration: 0,
  knownConsole: null,
  activeApp: null,

  snapshot() {
    return {
      connectionStatus: this.connectionStatus,
      connectedConsole: this.connectedConsole,
      lastError: this.lastError,
      inputReady: this.inputReady,
      channelIds: Object.fromEntries(Object.entries(this.channelIds).map(([k, v]) => [k, v ? v.toString('hex') : null])),
      textSessionActive: this.textSessionActive,
      textVersion: this.textVersion,
      currentText: this.currentText,
      activeApp: this.activeApp
    };
  },

  getChannelStatus() {
    const mgrs = {
      input: this.sgClient && this.sgClient.getManager('system_input')?._channel_manager,
      media: this.sgClient && this.sgClient.getManager('system_media')?._channel_manager,
      text: this.textChannelOpen ? { getStatus: () => true } : null
    };
    const out = {};
    for (const [k, cm] of Object.entries(mgrs)) {
      out[k] = { status: !!(cm && cm.getStatus && cm.getStatus()) };
      if (this.channelIds[k]) out[k].id = this.channelIds[k].toString('hex');
    }
    return out;
  }
};
