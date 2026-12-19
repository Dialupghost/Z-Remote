import { useState, useEffect, useRef } from 'react'
import { useXbox } from './hooks/useXbox'
import { useNativeXbox } from './hooks/useNativeXbox'
import { useReliability, useThrottledSticks } from './hooks/useReliability'
import DPad from './components/DPad'
import FaceButtons from './components/FaceButtons'
import Joystick from './components/Joystick'
import Touchpad from './components/Touchpad'
import ConnectionPanelNative from './components/ConnectionPanelNative'
import MediaControls from './components/MediaControls'
import Keyboard from './components/Keyboard'
import { hapticLight, hapticMedium } from './hooks/useHaptics'
import { Capacitor } from '@capacitor/core'

export default function App() {
  const ws = useXbox()
  const xbox = useNativeXbox(ws)
  const { isOffline, isNative } = useReliability({ status: xbox.status, wsConnected: xbox.wsConnected })

  const {
    status, consoles, wsConnected, latency,
    discover, connect, disconnect,
    sendButton, sendButtonHold, sendSticks, sendMedia, sendText, submitText, cancelText, sendIr, powerOff,
    mode, setMode, supportsNative, serverUrl, saveServerUrl
  } = xbox

  const throttledSticks = useThrottledSticks(sendSticks, 32)

  const [tab, setTab] = useState('pad')
  const [showConnect, setShowConnect] = useState(true)
  const [held, setHeld] = useState({})
  const [showTips, setShowTips] = useState(() => !localStorage.getItem('zremote_has_seen_tips'))

  useEffect(() => {
    if (status.connectionStatus === 'connected') setShowConnect(false)
    else setShowConnect(true)
  }, [status.connectionStatus])

  const press = (btn) => {
    hapticLight()
    sendButton(btn)
  }
  const browserSwipeTimers = useRef([])
  const browserSwipe = (direction, steps = 1) => {
    browserSwipeTimers.current.forEach(clearTimeout)
    browserSwipeTimers.current = []
    const count = Math.max(1, Math.min(8, steps))
    for (let i = 0; i < count; i++) {
      browserSwipeTimers.current.push(setTimeout(() => press(direction), i * 140))
    }
  }
  useEffect(() => () => browserSwipeTimers.current.forEach(clearTimeout), [])

  const hold = (btn, isHold) => {
    setHeld(h => ({ ...h, [btn]: isHold }))
    sendButtonHold(btn, isHold)
  }
  const handleStick = (which, { x, y }) => {
    if (which === 'left') throttledSticks({ leftX: x, leftY: y })
    else throttledSticks({ rightX: x, rightY: y })
  }
  const quickAction = (btn) => { hapticMedium(); press(btn) }

  const isConnected = status.connectionStatus === 'connected'

  return (
    <div className="min-h-[100dvh] w-full max-w-[520px] mx-auto flex flex-col bg-[#0a0a0a] relative">
      {/* Offline banner */}
      {isOffline && (
        <div className="sticky top-0 z-30 bg-red-600 text-white text-xs font-bold text-center py-1.5">Offline — check WiFi (must be same as Xbox)</div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-[#0a0a0a]/90 border-b border-white/5">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[11px] bg-gradient-to-br from-xbox to-xbox-dark flex items-center justify-center shadow-[0_4px_12px_rgba(16,124,16,0.35)]">
              <span className="text-[16px] font-black tracking-tight text-white">Z</span>
            </div>
            <div>
              <h1 className="text-[15px] font-extrabold tracking-tight leading-none flex items-center gap-1.5">
                Z-Remote <span className="text-[10px] font-black tracking-[0.16em] px-1.5 py-0.5 rounded-full bg-xbox text-white">XBOX ONE</span>
              </h1>
              <p className="text-[11px] text-white/40 font-medium flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${wsConnected || isNative ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]' : 'bg-red-500'}`} />
                {isNative && supportsNative ? `Direct ${mode === 'native' ? '• UDP' : '• Server'}` : wsConnected ? `WiFi • ${latency ? `${latency}ms` : '—'}` : 'Offline'} • {isConnected ? (status.inputReady ? 'Ready' : 'Linking…') : 'Idle'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={() => quickAction('nexus')} className="w-9 h-9 rounded-[11px] bg-[#1a1a1a] border border-white/10 flex items-center justify-center active:scale-95 transition" title="Xbox button">
              <span className="text-[13px] font-black">◉</span>
            </button>
            <button onClick={() => setShowConnect(v => !v)}
              className={`h-9 px-3.5 rounded-[11px] text-xs font-bold border transition active:scale-95 flex items-center gap-1.5 ${isConnected ? 'bg-emerald-500/15 border-emerald-500/20 text-emerald-400' : 'bg-white text-black border-white'}`}>
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-black/40'}`} />
              {isConnected ? 'Connected' : 'Connect'}
            </button>
          </div>
        </div>

        {/* Quick bar - always visible */}
        <div className="px-3 pb-3">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {[
              { id: 'guide', label: 'Guide', btn: 'nexus', icon: '⌘' },
              { id: 'home', label: 'Home', btn: 'nexus', icon: '⌂' },
              { id: 'view', label: 'View', btn: 'view', icon: '▭' },
              { id: 'menu', label: 'Menu', btn: 'menu', icon: '☰' },
              { id: 'up', label: 'Up', btn: 'up', icon: '↑' },
              { id: 'down', label: 'Down', btn: 'down', icon: '↓' },
              { id: 'back', label: 'Back', btn: 'b', icon: '↩' },
            ].map(q => (
              <button key={q.id} onClick={() => quickAction(q.btn)}
                className="shrink-0 h-8 px-3 rounded-full bg-[#1a1a1a] border border-white/10 text-xs font-semibold flex items-center gap-1 active:bg-[#252525] active:scale-[0.98] transition">
                <span className="text-[11px] opacity-60">{q.icon}</span> {q.label}
              </button>
            ))}
            <button onClick={() => { hapticLight(); powerOff() }}
              className="shrink-0 h-8 px-3 rounded-full bg-red-500/10 border border-red-500/20 text-xs font-bold text-red-400 flex items-center gap-1 active:scale-95 transition">⏻ Power</button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-3 py-3 pb-6 space-y-3">
        {showTips && (
          <div className="rounded-[14px] bg-white text-black p-3 flex items-start justify-between gap-3">
            <p className="text-xs font-medium leading-relaxed">🔒 Xbox will show a prompt or nothing happens until you allow connection: <b>Settings → Devices & connections → Remote features → Allow from any device = ON</b></p>
            <button onClick={() => { localStorage.setItem('zremote_has_seen_tips','1'); setShowTips(false) }} className="shrink-0 w-7 h-7 rounded-full bg-black/10 flex items-center justify-center">✕</button>
          </div>
        )}

        {showConnect && (
          <ConnectionPanelNative
            status={status}
            consoles={consoles}
            onDiscover={discover}
            onConnect={connect}
            onDisconnect={disconnect}
            mode={mode}
            setMode={setMode}
            supportsNative={supportsNative}
            serverUrl={serverUrl}
            saveServerUrl={saveServerUrl}
          />
        )}

        {!isConnected && !showConnect && (
          <div className="rounded-[16px] bg-white/5 border border-white/10 p-3 flex items-center justify-between">
            <p className="text-sm font-semibold">Connect your Xbox to start browsing</p>
            <button onClick={() => setShowConnect(true)} className="h-8 px-3 rounded-full bg-white text-black text-xs font-bold">Open</button>
          </div>
        )}

        {/* Tab switcher */}
        <div className="flex p-1 rounded-[14px] bg-[#111] border border-white/5">
          {[
            { id: 'pad', label: 'Pad', sub: 'D-Pad + A/B/X/Y' },
            { id: 'sticks', label: 'Sticks', sub: 'Analog • Touch' },
            { id: 'media', label: 'Media', sub: 'Play & TV' },
            { id: 'type', label: 'Type', sub: 'Keyboard' },
          ].map(t => (
            <button key={t.id} onClick={() => { hapticLight(); setTab(t.id) }}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-[11px] transition ${tab === t.id ? 'bg-white text-black shadow' : 'text-white/50 hover:text-white/80'}`}>
              <span className="text-[11px] font-black tracking-[0.1em]">{t.label}</span>
              <span className={`text-[10px] font-medium ${tab === t.id ? 'text-black/60' : 'text-white/30'}`}>{t.sub}</span>
            </button>
          ))}
        </div>

        {isConnected && !status.inputReady && (
          <div className="rounded-[14px] bg-amber-500/10 border border-amber-500/15 px-3 py-2.5 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-amber-500 flex items-center justify-center text-[11px] animate-pulse">…</span>
            <p className="text-xs font-semibold text-amber-200">{status.lastError || 'Opening the Xbox input channel…'}</p>
          </div>
        )}

        {tab === 'pad' && (
          <div className="space-y-3 animate-[fadeIn_0.2s_ease]">
            <div className="flex gap-2">
              <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; hold('left', true) }} onPointerUp={() => hold('left', false)} onPointerCancel={() => hold('left', false)} onLostPointerCapture={() => hold('left', false)}
                className={`flex-1 h-11 rounded-[12px] border font-black text-xs tracking-[0.12em] transition active:scale-[0.98] ${held.left ? 'bg-xbox border-xbox text-white' : 'bg-[#1e1e1e] border-white/10 text-white/70'}`}>LB</button>
              <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; hold('right', true) }} onPointerUp={() => hold('right', false)} onPointerCancel={() => hold('right', false)} onLostPointerCapture={() => hold('right', false)}
                className={`flex-1 h-11 rounded-[12px] border font-black text-xs tracking-[0.12em] transition active:scale-[0.98] ${held.right ? 'bg-xbox border-xbox text-white' : 'bg-[#1e1e1e] border-white/10 text-white/70'}`}>RB</button>
            </div>
            <div className="rounded-[20px] bg-[#111] border border-white/5 p-4">
              <div className="flex items-center justify-between gap-3">
                <DPad onPress={press} onHold={hold} />
                <div className="flex flex-col items-center gap-2">
                  <div className="flex gap-2">
                    <button onClick={() => press('view')} className="w-10 h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 flex items-center justify-center active:bg-[#252525] transition"><span className="text-[10px] font-black tracking-widest">VIEW</span></button>
                    <button onClick={() => press('nexus')} className="w-12 h-12 rounded-full bg-gradient-to-br from-white to-[#e5e5e5] text-black flex items-center justify-center shadow-[0_4px_12px_rgba(255,255,255,0.25)] active:scale-95 transition border border-black/10"><span className="text-[16px] font-black">X</span></button>
                    <button onClick={() => press('menu')} className="w-10 h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 flex items-center justify-center active:bg-[#252525] transition"><span className="text-[10px] font-black tracking-widest">MENU</span></button>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] font-bold tracking-[0.14em] text-white/30">XBOX ONE</p>
                    <p className="text-[10px] text-white/20">Hold D-Pad • LB/RB bumpers</p>
                  </div>
                </div>
                <FaceButtons onPress={press} />
              </div>
              <div className="flex gap-2 mt-3">
                <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; throttledSticks({ leftTrigger: 1 }) }} onPointerUp={() => throttledSticks({ leftTrigger: 0 })} onPointerCancel={() => throttledSticks({ leftTrigger: 0 })} onLostPointerCapture={() => throttledSticks({ leftTrigger: 0 })} className="flex-1 h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 text-xs font-bold active:bg-[#252525] transition">LT — pull</button>
                <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; throttledSticks({ rightTrigger: 1 }) }} onPointerUp={() => throttledSticks({ rightTrigger: 0 })} onPointerCancel={() => throttledSticks({ rightTrigger: 0 })} onLostPointerCapture={() => throttledSticks({ rightTrigger: 0 })} className="flex-1 h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 text-xs font-bold active:bg-[#252525] transition">RT — pull</button>
              </div>
            </div>
            <div className="rounded-[16px] bg-[#101010] border border-white/5 p-3">
              <p className="text-[11px] font-black tracking-[0.14em] text-white/40">BROWSING TIPS</p>
              <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                <div className="rounded-[12px] bg-[#1a1a1a] p-2.5 border border-white/5"><p className="font-bold">Edge / Apps</p><p className="text-white/40 leading-relaxed mt-1">D-Pad to move, <b className="text-white/70">A</b> select, <b className="text-white/70">B</b> back. Sticks for smooth scroll.</p></div>
                <div className="rounded-[12px] bg-[#1a1a1a] p-2.5 border border-white/5"><p className="font-bold">Dashboard</p><p className="text-white/40 leading-relaxed mt-1"><b className="text-white/70">Hold D-Pad</b> repeats. <b className="text-white/70">View/Menu</b> for options.</p></div>
              </div>
            </div>
          </div>
        )}

        {tab === 'sticks' && (
          <div className="space-y-3">
            <div className="rounded-[20px] bg-[#111] border border-white/5 p-4">
              <div className="flex justify-between gap-2">
                <Joystick label="L" size={132} color="#107C10" onMove={({ x, y }) => handleStick('left', { x, y })} onEnd={() => handleStick('left', { x: 0, y: 0 })} />
                <Joystick label="R" size={132} color="#0078D7" onMove={({ x, y }) => handleStick('right', { x, y })} onEnd={() => handleStick('right', { x: 0, y: 0 })} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; throttledSticks({ leftTrigger: 1 }) }} onPointerUp={() => throttledSticks({ leftTrigger: 0 })} onPointerCancel={() => throttledSticks({ leftTrigger: 0 })} onLostPointerCapture={() => throttledSticks({ leftTrigger: 0 })} className="h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 text-xs font-bold active:bg-[#252525]">LT Hold</button>
                <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; throttledSticks({ rightTrigger: 1 }) }} onPointerUp={() => throttledSticks({ rightTrigger: 0 })} onPointerCancel={() => throttledSticks({ rightTrigger: 0 })} onLostPointerCapture={() => throttledSticks({ rightTrigger: 0 })} className="h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 text-xs font-bold active:bg-[#252525]">RT Hold</button>
              </div>
              <p className="text-[11px] text-white/25 text-center mt-2">Left = scroll • Right = secondary — 60fps, keep phone awake</p>
            </div>
            <Touchpad onSwipe={press} onTap={() => press('a')} onHold={(h) => hold('menu', h)} />
            <div className="rounded-[14px] bg-blue-500/10 border border-blue-500/15 p-3 flex gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-blue-500/20 flex items-center justify-center shrink-0">💡</div>
              <p className="text-xs text-blue-200/80 leading-relaxed"><b className="text-blue-200">Smooth:</b> Drag slowly for pixel-precise Edge/YouTube. Haptics + 32ms throttle keeps Xbox happy.</p>
            </div>
          </div>
        )}

        {tab === 'media' && (
          <div className="space-y-3">
            <div className="rounded-[20px] bg-[#111] border border-white/5 p-4"><MediaControls onMedia={sendMedia} onIr={sendIr} /></div>
            <div className="rounded-[16px] bg-[#101010] border border-white/5 p-3">
              <p className="text-[11px] font-black tracking-[0.14em] text-white/40">QUICK ACTIONS</p>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {[['Guide','nexus'],['Home','a'],['Search','view'],['Parties','menu']].map(([label, btn]) => (
                  <button key={label} onClick={() => press(btn)} className="h-11 rounded-[12px] bg-[#1a1a1a] border border-white/5 text-sm font-semibold active:bg-[#222] transition">{label}</button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'type' && (<Keyboard onText={sendText} onSubmit={submitText} onCancel={cancelText} textSessionActive={status.textSessionActive} />)}

        <div className="rounded-[16px] bg-[#0f0f0f] border border-white/5 p-3">
          <p className="text-[11px] font-black tracking-[0.14em] text-white/30">SETUP CHECKLIST</p>
          <ul className="text-xs text-white/40 mt-2 space-y-1.5 leading-relaxed">
            <li className="flex gap-2"><span className="text-emerald-400">✓</span> Phone & Xbox on <b className="text-white/60">same Wi-Fi</b> (not guest)</li>
            <li className="flex gap-2"><span className="text-emerald-400">✓</span> Xbox: <b className="text-white/60">Settings → Devices & connections → Remote features → Enable ON</b></li>
            <li className="flex gap-2"><span className="text-emerald-400">✓</span> Xbox: <b className="text-white/60">Xbox app preferences → Allow from any device</b></li>
            {isNative && <li className="flex gap-2"><span className="text-blue-400">✓</span> Keep phone awake for reliable Direct-mode control — no PC needed</li>}
            {!isNative && <li className="flex gap-2"><span className="text-white/20">•</span> Web/PWA: keep Node server running on PC/Pi on the same network, or use Direct mode on Android</li>}
          </ul>
        </div>

        <div className="text-center pt-2 pb-1">
          <p className="text-[11px] text-white/20">Z-Remote v1.1 • Direct + Server • <a href="https://github.com/Dialupghost/Z-Remote" className="underline">GitHub</a></p>
          <p className="text-[11px] text-white/10 mt-1">60fps sticks • hold-repeat D-Pad • haptics • heartbeat • keep-awake • auto-reconnect</p>
        </div>
      </main>

      <div className="sticky bottom-0 bg-[#0a0a0a]/95 backdrop-blur-xl border-t border-white/5 px-3 py-2.5 flex items-center justify-between safe-bottom">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]' : 'bg-white/20'}`} />
          <span className="text-xs font-semibold text-white/70">{isConnected ? (status.connectedConsole?.name || status.connectedConsole?.ip || 'Xbox') : 'Not connected'}</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-white/30 font-mono">{status.activeApp ? 'APP' : isConnected ? 'DASH' : '—'}</span>
          {isNative && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-xbox/20 border border-xbox/30 text-xbox font-bold">{mode.toUpperCase()}</span>}
        </div>
        <div className="flex gap-1.5">
          <button onClick={() => press('a')} className="w-9 h-9 rounded-full bg-xbox text-white font-black text-sm active:scale-95 transition shadow-[0_2px_8px_rgba(16,124,16,0.4)]">A</button>
          <button onClick={() => press('b')} className="w-9 h-9 rounded-full bg-[#D83B01] text-white font-black text-sm active:scale-95 transition">B</button>
        </div>
      </div>

      <style>{`@keyframes fadeIn { from { opacity:0; transform: translateY(4px) } to { opacity:1; transform: translateY(0) } } .safe-bottom { padding-bottom: max(0.625rem, env(safe-area-inset-bottom)); }`}</style>
    </div>
  )
}
