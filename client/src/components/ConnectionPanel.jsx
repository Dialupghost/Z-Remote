import { useState } from 'react'

export default function ConnectionPanel({ status, consoles, onDiscover, onConnect, onDisconnect }) {
  const [ip, setIp] = useState('')
  const [scanning, setScanning] = useState(false)

  const handleScan = async () => {
    setScanning(true)
    await onDiscover(ip || undefined)
    setTimeout(() => setScanning(false), 2200)
  }

  const isConnected = status.connectionStatus === 'connected'
  const isConnecting = status.connectionStatus === 'connecting'
  const isDiscovering = status.connectionStatus === 'discovering'

  return (
    <div className="rounded-[20px] bg-[#111111] border border-white/10 overflow-hidden">
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.6)]' : isConnecting || isDiscovering ? 'bg-amber-500 animate-pulse' : 'bg-red-500'}`} />
          <div>
            <p className="text-[13px] font-bold tracking-wide">
              {isConnected ? (status.connectedConsole?.name || 'XBOX CONNECTED') : isConnecting ? 'CONNECTING...' : isDiscovering ? 'SCANNING...' : 'XBOX OFFLINE'}
            </p>
            <p className="text-[11px] text-white/40 font-mono">
              {isConnected ? `${status.connectedConsole?.ip || '—'} • ${status.inputReady ? 'INPUT READY' : 'PREPARING...'}` : status.lastError || 'Not connected to any console'}
            </p>
          </div>
        </div>
        <div className={`px-2.5 py-1 rounded-full text-[10px] font-black tracking-widest ${isConnected ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' : 'bg-white/5 text-white/30 border border-white/10'}`}>
          {isConnected ? (status.inputReady ? 'LIVE' : 'SYNCING') : 'IDLE'}
        </div>
      </div>

      {!isConnected && (
        <div className="px-4 pb-4 space-y-3">
          <div className="flex gap-2">
            <input
              value={ip}
              onChange={e => setIp(e.target.value)}
              placeholder="Xbox IP — e.g. 192.168.1.42"
              className="flex-1 h-11 px-4 rounded-[12px] bg-[#1a1a1a] border border-white/10 text-sm placeholder:text-white/30 focus:outline-none focus:border-xbox/50 focus:bg-[#1e1e1e] transition"
            />
            <button
              onClick={handleScan}
              disabled={scanning || isDiscovering}
              className="h-11 px-5 rounded-[12px] bg-white text-black text-sm font-bold active:scale-[0.98] transition disabled:opacity-50"
            >
              {scanning ? '…' : 'Scan'}
            </button>
          </div>

          {consoles.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] font-bold tracking-[0.14em] text-white/40">FOUND ON YOUR NETWORK</p>
              {consoles.map(c => (
                <button
                  key={c.address}
                  onClick={() => onConnect(c.address)}
                  className="w-full flex items-center justify-between p-3 rounded-[14px] bg-[#1e1e1e] border border-white/5 hover:border-xbox/30 hover:bg-[#222] transition text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[12px] bg-gradient-to-br from-xbox to-xbox-dark flex items-center justify-center text-white font-black">X</div>
                    <div>
                      <p className="text-sm font-semibold">{c.name || 'Xbox One'}</p>
                      <p className="text-xs text-white/40 font-mono">{c.address}</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-xbox text-white">Connect</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-[14px] bg-amber-500/10 border border-amber-500/15 p-3">
              <p className="text-xs font-semibold text-amber-300">No Xbox found? Check:</p>
              <ul className="text-xs text-amber-200/70 mt-1 space-y-0.5 list-disc list-inside">
                <li>Xbox and phone on same Wi-Fi</li>
                <li>Xbox ON (not standby)</li>
                <li>Settings → Devices & connections → Remote features → Allow connections from any device</li>
              </ul>
              <button onClick={() => onConnect(ip)} disabled={!ip} className="mt-2 text-xs font-bold text-amber-300 underline disabled:opacity-40">Try manual IP →</button>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => ip && onConnect(ip)}
              disabled={!ip || isConnecting}
              className="flex-1 h-11 rounded-[12px] bg-xbox text-white font-bold text-sm active:scale-[0.98] transition disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {isConnecting ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : null}
              {isConnecting ? 'Connecting…' : 'Connect to IP'}
            </button>
          </div>
        </div>
      )}

      {isConnected && (
        <div className="px-4 pb-4 flex gap-2">
          <button onClick={onDisconnect} className="flex-1 h-10 rounded-[12px] bg-white/5 border border-white/10 text-sm font-semibold hover:bg-white/10 transition">
            Disconnect
          </button>
          <button onClick={handleScan} className="px-4 h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 text-sm font-semibold hover:bg-[#252525] transition">
            Rescan
          </button>
        </div>
      )}
    </div>
  )
}
