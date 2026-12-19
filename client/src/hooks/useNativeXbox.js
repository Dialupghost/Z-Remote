import { useEffect, useState, useCallback } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { KeepAwake } from '@capacitor-community/keep-awake'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

const isNative = Capacitor.isNativePlatform()

let NativeXbox = null
try {
  NativeXbox = registerPlugin('NativeXbox')
} catch (e) {
  console.warn('NativeXbox plugin not available (will use WS fallback)', e)
}

export function useNativeXbox(wsHook) {
  const [mode, setMode] = useState(isNative && NativeXbox ? 'native' : 'hybrid')
  const [nativeStatus, setNativeStatus] = useState({
    connectionStatus: 'disconnected',
    connectedConsole: null,
    lastError: null,
    inputReady: false,
    supportsNative: !!NativeXbox
  })
  const [serverUrl, setServerUrl] = useState(localStorage.getItem('zremote_server_url') || '')

  useEffect(() => {
    if (isNative) {
      Preferences.get({ key: 'server_url' }).then(({ value }) => {
        if (value) setServerUrl(value)
      })
      KeepAwake.keepAwake().catch(() => {})
      return () => { KeepAwake.allowSleep().catch(() => {}) }
    }
  }, [])

  const saveServerUrl = useCallback(async (url) => {
    setServerUrl(url)
    localStorage.setItem('zremote_server_url', url)
    if (isNative) {
      await Preferences.set({ key: 'server_url', value: url })
    }
  }, [])

  const nativeDiscover = useCallback(async (ip) => {
    if (!NativeXbox) return null
    try {
      const res = await NativeXbox.discover({ ip: ip || '' })
      return res.consoles || []
    } catch (e) {
      console.warn('native discover failed, fallback', e)
      return null
    }
  }, [])

  const nativeConnect = useCallback(async (ip) => {
    if (!NativeXbox) throw new Error('Native plugin not installed')
    const res = await NativeXbox.connect({ ip })
    setNativeStatus(s => ({ ...s, connectionStatus: 'connected', connectedConsole: { ip, name: res.name || null }, inputReady: true, lastError: null }))
    return res
  }, [])

  const nativeDisconnect = useCallback(async () => {
    if (!NativeXbox) return
    try { await NativeXbox.disconnect() } catch {}
    setNativeStatus(s => ({ ...s, connectionStatus: 'disconnected', inputReady: false, connectedConsole: null }))
  }, [])

  const nativeButton = useCallback(async (button) => {
    if (!NativeXbox) return wsHook.sendButton(button)
    try {
      await Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
      await NativeXbox.sendButton({ button })
    } catch (e) {
      console.warn('native button failed', e)
      wsHook.sendButton(button)
    }
  }, [wsHook])

  const nativeSticks = useCallback(async (sticks) => {
    if (!NativeXbox) return wsHook.sendSticks(sticks)
    try { await NativeXbox.sendSticks(sticks) } catch {}
  }, [wsHook])

  const nativeMedia = useCallback(async (cmd) => {
    if (!NativeXbox) return wsHook.sendMedia(cmd)
    try { await NativeXbox.sendMedia({ cmd }) } catch { wsHook.sendMedia(cmd) }
  }, [wsHook])

  const nativeText = useCallback(async (text) => {
    if (!NativeXbox) return wsHook.sendText(text)
    try { await NativeXbox.sendText({ text }) } catch { wsHook.sendText(text) }
  }, [wsHook])

  const discover = useCallback(async (ip) => {
    if (mode === 'native' && NativeXbox) {
      const consoles = await nativeDiscover(ip)
      if (consoles && consoles.length !== null) return consoles
    }
    return wsHook.discover(ip)
  }, [mode, nativeDiscover, wsHook])

  const connect = useCallback(async (ip) => {
    if (mode === 'native' && NativeXbox) {
      try {
        return await nativeConnect(ip)
      } catch (e) {
        console.warn('native connect failed, trying hybrid', e)
        setNativeStatus(s => ({ ...s, lastError: e.message || String(e) }))
        return wsHook.connect(ip)
      }
    }
    return wsHook.connect(ip)
  }, [mode, nativeConnect, wsHook])

  const disconnect = useCallback(async () => {
    if (mode === 'native' && NativeXbox) await nativeDisconnect()
    wsHook.disconnect()
  }, [mode, nativeDisconnect, wsHook])

  const status = mode === 'native' && nativeStatus.supportsNative && nativeStatus.connectionStatus === 'connected' ? nativeStatus : wsHook.status
  const sendButton = mode === 'native' && NativeXbox ? nativeButton : wsHook.sendButton
  const sendSticks = mode === 'native' && NativeXbox ? nativeSticks : wsHook.sendSticks
  const sendMedia = mode === 'native' && NativeXbox ? nativeMedia : wsHook.sendMedia
  const sendText = mode === 'native' && NativeXbox ? nativeText : wsHook.sendText

  return {
    mode, setMode,
    isNative,
    supportsNative: !!NativeXbox,
    status,
    consoles: wsHook.consoles,
    wsConnected: wsHook.wsConnected,
    latency: wsHook.latency,
    serverUrl, saveServerUrl,
    discover, connect, disconnect,
    sendButton,
    sendButtonHold: wsHook.sendButtonHold,
    sendSticks,
    sendGamepad: wsHook.sendGamepad,
    sendMedia,
    sendText,
    submitText: wsHook.submitText,
    cancelText: wsHook.cancelText,
    sendIr: wsHook.sendIr,
    powerOff: wsHook.powerOff,
    nativeStatus,
    raw: wsHook
  }
}
