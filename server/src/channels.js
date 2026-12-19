'use strict';

const Packer = require('xbox-smartglass-core-node/src/packet/packer');

const CHANNEL_DEFS = [
  { name: 'input', manager: 'system_input', uuid: 'fa20b8ca66fb46e0adb60b978a59d35f', clientId: 10 },
  { name: 'media', manager: 'system_media', uuid: '48a9ca24eb6d4e128c43d57469edd3cd', clientId: 11 },
  { name: 'text', manager: null, uuid: '7af3e6a2488b40cba93179c04b7da3a0', clientId: 12 },
];

function adoptChannelIntoManager(client, def, channelId) {
  if (!def.manager) return;
  const cm = client.getManager(def.manager)?._channel_manager;
  if (!cm) return;
  cm._channel_status = true;
  cm._channel_server_id = channelId;
  cm._smartglass = client;
}

function openChannels(client, { staggerMs, onOpen, onRejected, onSendError }) {
  const onResponse = (response) => {
    const payload = response.packet_decoded?.protected_payload;
    if (!payload) return;
    const def = CHANNEL_DEFS.find(c => c.clientId === payload.channel_request_id);
    if (!def) return;
    if (payload.result !== 0 || !payload.target_channel_id) {
      if (onRejected) onRejected(def, payload.result ?? -1);
      return;
    }
    if (onOpen) onOpen(def, Buffer.from(payload.target_channel_id));
  };
  client._events.on('_on_start_channel_response', onResponse);

  const timers = CHANNEL_DEFS.map((def, i) =>
    setTimeout(() => {
      try {
        const request = Packer('message.start_channel_request');
        request.set('channel_request_id', def.clientId);
        request.set('title_id', 0);
        request.set('service', Buffer.from(def.uuid, 'hex'));
        request.set('activity_id', 0);
        client._console.get_requestnum();
        client._send(request.pack(client._console));
      } catch (err) {
        if (onSendError) onSendError(def, err);
      }
    }, i * staggerMs)
  );

  return () => {
    timers.forEach(clearTimeout);
    client._events.off('_on_start_channel_response', onResponse);
  };
}

function forceOpenChannelsFor(client, state) {
  const cleanup = openChannels(client, {
    staggerMs: 150,
    onOpen: (def, channelId) => {
      console.log(`[channels] ${def.name} opened: ${channelId.toString('hex')}`);
      state.channelIds[def.name] = channelId;
      if (def.name === 'text') {
        state.textChannelOpen = true;
        state.textChannelId = channelId;
        state.textSessionActive = false;
      }
      adoptChannelIntoManager(client, def, channelId);
    },
    onRejected: (def, result) => {
      console.warn(`[channels] ${def.name} rejected: ${result}`);
    },
    onSendError: (def, err) => {
      console.warn(`[channels] ${def.name} send error:`, err.message);
    }
  });
  // cleanup after 10s
  setTimeout(cleanup, 10000);
  return cleanup;
}

module.exports = { CHANNEL_DEFS, adoptChannelIntoManager, openChannels, forceOpenChannelsFor };
