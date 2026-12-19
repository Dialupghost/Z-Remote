import { useCallback, useEffect, useState } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

const isNative = Capacitor.isNativePlatform()
const supportsNativePlugin = isNative && Capacitor.isPluginAvailable('NativeXbox')
const NativeXbox = supportsNativePlugin ? registerPlugin('NativeXbox') : null

const initialNativeStatus = {
  connectionStatus: 'disconnected', connectedConsole: null, lastError: null,
  inputReady: false, channelIds: {}, textSessionActive: false,
  supportsNative: supportsNativePlugin,
}

export function useNativeXbox(wsHook) {
  const [mode, setMode] = useState(isNative && supportsNativePlugin ? 'native' : 'hybrid')
  const [nativeStatus, setNativeStatus] = useState(initialNativeStatus)
  const [nativeConsoles, setNativeConsoles] = useState([])
  const [serverUrl, setServerUrl] = useState(localStorage.getItem('zremote_server_url') || '')

  useEffect(() => {
    if (!isNative) return undefined
    let active = true
    Preferences.get({ key: 'server_url' }).then(({ value }) => {
      if (!active || !value) return
      setServerUrl(value)
      localStorage.setItem('zremote_server_url', value)
      wsHook.setServerUrl(value)
    }).catch(() => {})
    if (!NativeXbox) return () => { active = false }
    let listeners = []
    Promise.all([
      NativeXbox.addListener('status', (next) => setNativeStatus(s => ({ ...s, ...next, supportsNative: true }))),
      NativeXbox.addListener('textSession', ({ active: textSessionActive }) => setNativeStatus(s => ({ ...s, textSessionActive }))),
      NativeXbox.addListener('connected', (next) => setNativeStatus(s => ({ ...s, ...next, connectionStatus: 'connected', supportsNative: true }))),
    ]).then((items) => { listeners = items }).catch(() => {})
    return () => {
      active = false
      listeners.forEach(listener => listener.remove())
    }
  }, [wsHook.setServerUrl])

  const saveServerUrl = useCallback(async (url) => {
    const normalized = url.trim().replace(/\/$/, '')
    try { if (normalized) new URL(normalized.includes('://') ? normalized : `http://${normalized}`) }
    catch { throw new Error('Enter a valid server URL, for example http://192.168.1.10:3000') }
    setServerUrl(normalized)
    localStorage.setItem('zremote_server_url', normalized)
    wsHook.setServerUrl(normalized)
    if (isNative) await Preferences.set({ key: 'server_url', value: normalized })
  }, [wsHook.setServerUrl])

  const nativeDiscover = useCallback(async (ip) => {
    if (!NativeXbox) return null
    setNativeStatus(s => ({ ...s, connectionStatus: 'discovering', lastError: null }))
    try {
      const res = await NativeXbox.discover({ ip: ip || '' })
      const list = res.consoles || []
      setNativeConsoles(list)
      setNativeStatus(s => ({ ...s, connectionStatus: s.connectedConsole ? 'connected' : 'disconnected' }))
      return list
    } catch (error) {
      const message = error?.message || String(error)
      setNativeStatus(s => ({ ...s, connectionStatus: 'disconnected', lastError: message }))
      return []
    }
  }, [])

  const nativeConnect = useCallback(async (ip) => {
    if (!NativeXbox) throw new Error('Native Xbox plugin is not available in this build')
    setNativeStatus(s => ({ ...s, connectionStatus: 'connecting', lastError: null, inputReady: false }))
    try {
      const result = await NativeXbox.connect({ ip })
      setNativeStatus(s => ({ ...s, ...result, connectionStatus: 'connected', lastError: null }))
      return result
    } catch (error) {
      const message = error?.message || String(error)
      setNativeStatus(s => ({ ...s, connectionStatus: 'disconnected', inputReady: false, lastError: message }))
      throw error
    }
  }, [])

  const nativeDisconnect = useCallback(async () => {
    try { await NativeXbox?.disconnect() }
    finally { setNativeStatus(s => ({ ...s, ...initialNativeStatus, supportsNative: true })) }
  }, [])

  const directCall = useCallback(async (method, args = {}) => {
    if (!NativeXbox) return false
    try { await NativeXbox[method](args); return true }
    catch (error) {
      const message = error?.message || String(error)
      setNativeStatus(s => ({ ...s, lastError: message }))
      console.warn(`NativeXbox.${method} failed:`, error)
      return false
    }
  }, [])

  const nativeButton = useCallback(async (button) => {
    await Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    return directCall('sendButton', { button })
  }, [directCall])
  const nativeButtonHold = useCallback((button, hold) => directCall('sendButtonHold', { button, hold }), [directCall])
  const nativeSticks = useCallback((sticks) => directCall('sendSticks', sticks), [directCall])
  const nativeMedia = useCallback((cmd) => directCall('sendMedia', { cmd }), [directCall])
  const nativeText = useCallback((text) => directCall('sendText', { text }), [directCall])
  const nativeSubmitText = useCallback(() => directCall('submitText'), [directCall])
  const nativeCancelText = useCallback(() => directCall('cancelText'), [directCall])
  const nativePowerOff = useCallback(() => directCall('powerOff'), [directCall])
  const nativeIr = useCallback(async () => {
    setNativeStatus(s => ({ ...s, lastError: 'Infrared TV control is not supported by Xbox SmartGlass over Wi-Fi.' }))
    return false
  }, [])

  const discover = useCallback(async (ip) => {
    if (mode === 'native' && NativeXbox) return nativeDiscover(ip)
    return wsHook.discover(ip)
  }, [mode, nativeDiscover, wsHook.discover])

  const connect = useCallback(async (ip) => {
    if (mode === 'native' && NativeXbox) {
      try { return await nativeConnect(ip) }
      catch { return false }
    }
    const ok = await wsHook.connect(ip)
    if (!ok) setNativeStatus(s => ({ ...s, lastError: 'Server is not connected. Check the configured server URL and Wi-Fi.' }))
    return ok
  }, [mode, nativeConnect, wsHook.connect])

  const disconnect = useCallback(async () => {
    if (mode === 'native' && NativeXbox) return nativeDisconnect()
    return wsHook.disconnect()
  }, [mode, nativeDisconnect, wsHook.disconnect])

  const direct = mode === 'native' && !!NativeXbox
  const status = direct ? nativeStatus : wsHook.status
  return {
    mode, setMode, isNative, supportsNative: supportsNativePlugin, status,
    consoles: direct ? nativeConsoles : wsHook.consoles,
    wsConnected: wsHook.wsConnected, latency: wsHook.latency,
    serverUrl, saveServerUrl, discover, connect, disconnect,
    sendButton: direct ? nativeButton : wsHook.sendButton,
    sendButtonHold: direct ? nativeButtonHold : wsHook.sendButtonHold,
    sendSticks: direct ? nativeSticks : wsHook.sendSticks,
    sendGamepad: direct ? nativeSticks : wsHook.sendGamepad,
    sendMedia: direct ? nativeMedia : wsHook.sendMedia,
    sendText: direct ? nativeText : wsHook.sendText,
    submitText: direct ? nativeSubmitText : wsHook.submitText,
    cancelText: direct ? nativeCancelText : wsHook.cancelText,
    sendIr: direct ? nativeIr : wsHook.sendIr,
    powerOff: direct ? nativePowerOff : wsHook.powerOff,
    nativeStatus, raw: wsHook,
  }
}
