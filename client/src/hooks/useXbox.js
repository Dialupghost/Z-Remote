import { useEffect, useRef, useState, useCallback } from 'react'

const WS_URL = (() => {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
  // use current host, but for dev server proxy we need to respect port remapping
  // In production, server and client served from same port (3000). In dev, WS proxied via 5173.
  // So just use location.host
  return `${proto}//${location.host}/ws`
})()

export function useXbox() {
  const [status, setStatus] = useState({
    connectionStatus: 'disconnected',
    connectedConsole: null,
    lastError: null,
    inputReady: false,
    channelIds: {},
    textSessionActive: false,
  })
  const [consoles, setConsoles] = useState([])
  const [latency, setLatency] = useState(null)
  const [wsConnected, setWsConnected] = useState(false)
  const wsRef = useRef(null)
  const reconnectTimer = useRef(null)
  const pingInterval = useRef(null)

  const connectWs = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return
    const ws = new WebSocket(WS_URL)
    wsRef.current = ws

    ws.onopen = () => {
      setWsConnected(true)
      // ping for latency
      pingInterval.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          const t0 = Date.now()
          ws.send(JSON.stringify({ type: 'ping', payload: { t0 } }))
          // we measure on pong
          ws._pingT0 = t0
        }
      }, 3000)
    }
    ws.onclose = () => {
      setWsConnected(false)
      clearInterval(pingInterval.current)
      // auto reconnect ws
      reconnectTimer.current = setTimeout(connectWs, 2000)
    }
    ws.onerror = () => {
      ws.close()
    }
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)
        const { type, payload } = msg
        switch (type) {
          case 'state':
            setStatus(payload)
            break
          case 'connected':
          case 'ready':
          case 'disconnected':
            // state will follow
            break
          case 'pong':
            if (ws._pingT0) setLatency(Date.now() - ws._pingT0)
            break
          case 'discover_result':
            setConsoles(payload)
            break
          case 'text_session':
            setStatus(s => ({ ...s, textSessionActive: payload.active }))
            break
          case 'error':
            console.warn('[ws error]', payload)
            break
          default:
            // console.log('[ws]', type, payload)
            break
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

  const send = useCallback((type, payload = {}) => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) return false
    ws.send(JSON.stringify({ type, payload }))
    return true
  }, [])

  // Fallback HTTP discover for initial load if WS not ready
  const discover = useCallback(async (ip) => {
    if (send('discover', { ip })) return
    try {
      const r = await fetch(`/api/discover${ip ? `?ip=${encodeURIComponent(ip)}` : ''}`)
      const j = await r.json()
      if (j.ok) setConsoles(j.consoles || [])
    } catch {}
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
    status, consoles, wsConnected, latency,
    discover, connect, disconnect,
    sendButton, sendButtonHold, sendSticks, sendGamepad,
    sendMedia, sendText, submitText, cancelText, sendIr, powerOff,
    sendRaw: send
  }
}
