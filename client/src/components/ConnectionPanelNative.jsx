import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'

export default function ConnectionPanelNative({ status, consoles, onDiscover, onConnect, onDisconnect, mode, setMode, supportsNative, serverUrl, saveServerUrl }) {
  const [ip, setIp] = useState('')
  const [customServer, setCustomServer] = useState(serverUrl || '')
  const [serverError, setServerError] = useState('')
  const [scanning, setScanning] = useState(false)
  const [hasScanned, setHasScanned] = useState(false)
  const isNative = Capacitor.isNativePlatform()

  useEffect(() => setCustomServer(serverUrl || ''), [serverUrl])

  const handleSaveServer = async () => {
    try {
      await saveServerUrl(customServer)
      setServerError('')
    } catch (error) {
      setServerError(error?.message || 'Could not save server URL')
    }
  }

  const handleScan = async () => {
    setScanning(true)
    setHasScanned(true)
    try {
      await onDiscover(ip || undefined)
    } finally {
      setTimeout(() => setScanning(false), 700)
    }
  }

  const isConnected = status.connectionStatus === 'connected'
  const isConnecting = status.connectionStatus === 'connecting'
  const isDiscovering = status.connectionStatus === 'discovering'

  return (
    <div className="ui-card">
      {/* Mode switcher is only available in the native Android app. */}
      {isNative && supportsNative && (
        <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.015] px-4 py-3">
          <p className="text-[11px] font-black tracking-[0.14em] text-white/40">CONNECTION MODE</p>
          <div className="flex p-1 rounded-full border border-white/[0.06] bg-black/20">
            {[
              { id: 'native', label: 'Direct' },
              { id: 'hybrid', label: 'Server' }
            ].map(m => (
              <button key={m.id} onClick={() => setMode(m.id)} aria-pressed={mode === m.id}
                className={`min-h-10 px-3 rounded-full text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 ${mode === m.id ? 'bg-xbox text-white shadow' : 'text-white/40'}`}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {isNative && supportsNative && mode === 'native' && (
        <div className="border-b border-emerald-400/10 bg-emerald-400/[0.055] px-4 py-3">
          <p className="text-xs font-semibold text-emerald-300">⚡ Direct mode — phone → Xbox (no PC needed)</p>
          <p className="text-[11px] text-emerald-200/60">Both devices must be on same WiFi. If Direct fails, switch to Server.</p>
        </div>
      )}
      {isNative && mode === 'hybrid' && (
        <div className="border-b border-blue-400/10 bg-blue-400/[0.05] px-4 py-3">
          <p className="text-xs font-semibold text-blue-300">🖥️ Server mode — needs Node server on same WiFi</p>
          <div className="flex gap-2 mt-1.5">
            <input aria-label="Server address" value={customServer} onChange={e => setCustomServer(e.target.value)} placeholder="http://192.168.1.10:3000"
              className="flex-1 h-8 px-3 rounded-full bg-[#0a0a0a] border border-white/10 text-xs placeholder:text-white/25 focus:outline-none focus:border-blue-500/50" />
            <button onClick={handleSaveServer} className="h-10 rounded-full bg-emerald-400 px-4 text-[11px] font-bold text-black transition hover:bg-emerald-300 active:scale-95">Save</button>
          </div>
          {serverError && <p role="alert" className="text-[11px] text-red-300 mt-1">{serverError}</p>}
          {serverUrl && <p className="text-[11px] text-white/30 mt-1 font-mono truncate">Server: {serverUrl}</p>}
        </div>
      )}

      <div role="status" aria-live="polite" className="flex items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <div className={`h-3 w-3 shrink-0 rounded-full ${isConnected ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.6)]' : isConnecting || isDiscovering ? 'bg-amber-500 animate-pulse' : 'bg-red-500'}`} />
          <div className="min-w-0">
            <p className="text-[13px] font-bold tracking-wide">
              {isConnected ? (status.connectedConsole?.name || 'XBOX CONNECTED') : isConnecting ? 'CONNECTING...' : isDiscovering ? 'SCANNING...' : 'XBOX OFFLINE'}
            </p>
            <p className="truncate text-[11px] text-white/40 font-mono">
              {isConnected ? `${status.connectedConsole?.ip || '—'} • ${status.inputReady ? 'INPUT READY' : status.lastError || 'PREPARING...'}` : status.lastError || (mode === 'native' ? 'Tap Scan — phone must be on same WiFi as Xbox' : 'Not connected')}
            </p>
          </div>
        </div>
        <div className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-black tracking-widest ${isConnected ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' : 'bg-white/5 text-white/30 border border-white/10'}`}>
          {isConnected ? (status.inputReady ? 'LIVE' : 'SYNCING') : 'IDLE'}
        </div>
      </div>

      {!isConnected && (
        <div className="px-4 pb-4 space-y-3">
          <div className="flex gap-2">
            <input aria-label="Xbox IP address" inputMode="decimal" autoCapitalize="none" value={ip} onChange={e => setIp(e.target.value)} placeholder="Xbox IP — e.g. 192.168.1.42"
              className="flex-1 h-11 px-4 rounded-[13px] border border-white/[0.08] bg-black/20 text-sm placeholder:text-white/30 focus:outline-none focus:border-xbox/50 focus:bg-[#1e1e1e] transition" />
            <button onClick={handleScan} disabled={scanning || isDiscovering}
              className="h-11 px-5 rounded-[12px] bg-white/[0.08] border border-white/[0.08] text-white text-sm font-bold active:scale-[0.98] transition disabled:opacity-50">
              {scanning ? <><span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/25 border-t-white" /><span className="sr-only">Searching</span></> : 'Scan'}
            </button>
          </div>

          {consoles.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] font-bold tracking-[0.14em] text-white/40">FOUND ON YOUR NETWORK</p>
              {consoles.map(c => (
                <button key={c.address} onClick={() => onConnect(c.address)}
                  className="w-full flex items-center justify-between p-3 rounded-[16px] border border-white/[0.06] bg-white/[0.025] hover:border-xbox/30 hover:bg-[#222] transition text-left">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[12px] bg-gradient-to-br from-xbox to-xbox-dark flex items-center justify-center text-white font-black">X</div>
                    <div><p className="text-sm font-semibold">{c.name || 'Xbox One'}</p><p className="text-xs text-white/40 font-mono">{c.address}</p></div>
                  </div>
                  <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-xbox text-white">Connect</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-[16px] border border-white/[0.06] bg-white/[0.025] p-3.5">
              <p className="text-xs font-semibold text-white/70">{scanning ? 'Searching your Wi-Fi for Xbox…' : hasScanned ? 'No Xbox found on this network' : 'Scan your network or enter the Xbox IP above'}</p>
              {hasScanned && !scanning && (
                <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-white/40">
                  <li>• Phone and Xbox must use the same non-guest Wi-Fi.</li>
                  <li>• Enable Remote features and allow connections from any device.</li>
                  <li>• You can enter the console IP from Network settings above.</li>
                </ul>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={() => ip && onConnect(ip)} disabled={!ip || isConnecting}
              className="flex-1 h-11 rounded-[12px] bg-emerald-500 text-white font-bold text-sm shadow-[0_6px_18px_rgba(16,124,16,0.18)] active:scale-[0.98] transition disabled:opacity-40 flex items-center justify-center gap-2">
              {isConnecting ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : null}
              {isConnecting ? 'Connecting…' : 'Connect to IP'}
            </button>
          </div>
          {isNative && !supportsNative && (
            <p className="text-[11px] text-white/20 text-center">Direct mode is unavailable in this build — using Server mode.</p>
          )}
        </div>
      )}

      {isConnected && (
        <div className="px-4 pb-4 flex gap-2">
          <button onClick={onDisconnect} className="flex-1 h-10 rounded-[12px] bg-white/[0.045] border border-white/[0.08] text-sm font-semibold text-white/75 hover:bg-white/[0.08] transition">Disconnect</button>
          <button onClick={handleScan} className="px-4 h-10 rounded-[12px] bg-white/[0.045] border border-white/[0.08] text-sm font-semibold text-white/75 hover:bg-white/[0.08] transition">Rescan</button>
        </div>
      )}
    </div>
  )
}
