import { useEffect, useRef, useState, useCallback } from 'react'

function getWebSocketUrl(serverUrl = '') {
  if (serverUrl) {
    const base = new URL(serverUrl.includes('://') ? serverUrl : `http://${serverUrl}`)
    base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
    base.pathname = '/ws'
    base.search = ''
    base.hash = ''
    return base.toString()
  }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${location.host}/ws`
}

export function useXbox() {
  const [status, setStatus] = useState({
    connectionStatus: 'disconnected', connectedConsole: null, lastError: null,
    inputReady: false, channelIds: {}, textSessionActive: false,
  })
  const [consoles, setConsoles] = useState([])
  const [latency, setLatency] = useState(null)
  const [wsConnected, setWsConnected] = useState(false)
  const wsRef = useRef(null)
  const reconnectTimer = useRef(null)
  const pingInterval = useRef(null)
  const endpointRef = useRef(getWebSocketUrl(localStorage.getItem('zremote_server_url') || ''))

  const connectWs = useCallback(() => {
    if (wsRef.current && [WebSocket.OPEN, WebSocket.CONNECTING].includes(wsRef.current.readyState)) return
    const ws = new WebSocket(endpointRef.current)
    wsRef.current = ws
    ws.onopen = () => {
      setWsConnected(true)
      pingInterval.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          const t0 = Date.now()
          ws.send(JSON.stringify({ type: 'ping', payload: { t0 } }))
          ws._pingT0 = t0
        }
      }, 3000)
    }
    ws.onclose = () => {
      setWsConnected(false)
      clearInterval(pingInterval.current)
      reconnectTimer.current = setTimeout(connectWs, 2000)
    }
    ws.onerror = () => ws.close()
    ws.onmessage = (e) => {
      try {
        const { type, payload } = JSON.parse(e.data)
        switch (type) {
          case 'state': setStatus(payload); break
          case 'pong': if (ws._pingT0) setLatency(Date.now() - ws._pingT0); break
          case 'discover_result': setConsoles(payload); break
          case 'text_session': setStatus(s => ({ ...s, textSessionActive: payload.active })); break
          case 'error': console.warn('[ws error]', payload); break
          default: break
        }
      } catch {}
    }
  }, [])

  useEffect(() => {
    connectWs()
    return () => {
      clearInterval(pingInterval.current)
      clearTimeout(reconnectTimer.current)
      wsRef.current?.close()
    }
  }, [connectWs])

  const setServerUrl = useCallback((serverUrl) => {
    let endpoint
    try { endpoint = getWebSocketUrl(serverUrl || '') }
    catch { return false }
    if (endpoint === endpointRef.current) return true
    endpointRef.current = endpoint
    clearTimeout(reconnectTimer.current)
    const current = wsRef.current
    if (current && current.readyState !== WebSocket.CLOSED) current.close()
    else connectWs()
    return true
  }, [connectWs])

  const send = useCallback((type, payload = {}) => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) return false
    ws.send(JSON.stringify({ type, payload }))
    return true
  }, [])

  const discover = useCallback(async (ip) => {
    if (send('discover', { ip })) return true
    try {
      const endpoint = new URL(endpointRef.current)
      endpoint.protocol = endpoint.protocol === 'wss:' ? 'https:' : 'http:'
      endpoint.pathname = '/api/discover'
      endpoint.search = ip ? `?ip=${encodeURIComponent(ip)}` : ''
      const r = await fetch(endpoint.toString())
      const j = await r.json()
      if (j.ok) { setConsoles(j.consoles || []); return true }
      return false
    } catch { return false }
  }, [send])

  const connect = useCallback((ip) => send('connect', { ip }), [send])
  const disconnect = useCallback(() => send('disconnect'), [send])
  const sendButton = useCallback((button) => send('button', { button }), [send])
  const sendButtonHold = useCallback((button, hold) => send('button_hold', { button, hold }), [send])
  const sendSticks = useCallback((sticks) => send('sticks', sticks), [send])
  const sendGamepad = useCallback((state) => send('gamepad', state), [send])
  const sendMedia = useCallback((cmd) => send('media', { cmd }), [send])
  const sendText = useCallback((text) => send('text_input', { text }), [send])
  const submitText = useCallback(() => send('text_submit'), [send])
  const cancelText = useCallback(() => send('text_cancel'), [send])
  const sendIr = useCallback((cmd) => send('ir', { cmd }), [send])
  const powerOff = useCallback(() => send('power_off'), [send])

  return {
    status, consoles, wsConnected, latency, setServerUrl,
    discover, connect, disconnect, sendButton, sendButtonHold, sendSticks, sendGamepad,
    sendMedia, sendText, submitText, cancelText, sendIr, powerOff, sendRaw: send,
  }
}
