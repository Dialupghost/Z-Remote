import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'

// Reliability helpers: immersive, offline detection, keep-awake, error reporting
export function useReliability({ status, wsConnected }) {
  const isNative = Capacitor.isNativePlatform()

  useEffect(() => {
    if (isNative) {
      // edge-to-edge, dark status bar
      StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {})
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
      StatusBar.setBackgroundColor({ color: '#0a0a0a' }).catch(() => {})
      SplashScreen.hide().catch(() => {})
    }

    // handle app resume: re-check connection
    let listener
    if (isNative) {
      App.addListener('resume', () => {
        // WebSocket layer already auto-reconnects, but nudge it
        window.dispatchEvent(new Event('zremote-resume'))
      }).then(h => { listener = h })
    }

    // prevent accidental swipe-back, zoom
    const preventZoom = (e) => {
      if (e.touches && e.touches.length > 1) e.preventDefault()
    }
    document.addEventListener('touchmove', preventZoom, { passive: false })

    return () => {
      document.removeEventListener('touchmove', preventZoom)
      if (listener) listener.remove()
    }
  }, [isNative])

  // network status banner
  const isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false

  return { isOffline, isNative }
}

// Debounce hook for sticks to avoid flooding Xbox (max ~30hz)
export function useThrottledSticks(sendSticks, interval = 32) {
  const last = useRef(0)
  const pending = useRef(null)
  return (sticks) => {
    const now = Date.now()
    if (now - last.current >= interval) {
      last.current = now
      sendSticks(sticks)
    } else {
      if (pending.current) clearTimeout(pending.current)
      pending.current = setTimeout(() => {
        last.current = Date.now()
        sendSticks(sticks)
      }, interval)
    }
  }
}
