import { useState, useEffect } from 'react'
import { useXbox } from './hooks/useXbox'
import DPad from './components/DPad'
import FaceButtons from './components/FaceButtons'
import Joystick from './components/Joystick'
import Touchpad from './components/Touchpad'
import ConnectionPanel from './components/ConnectionPanel'
import MediaControls from './components/MediaControls'
import Keyboard from './components/Keyboard'
import { hapticLight, hapticMedium, vibrate } from './hooks/useHaptics'

export default function App() {
  const {
    status, consoles, wsConnected, latency,
    discover, connect, disconnect,
    sendButton, sendButtonHold, sendSticks, sendMedia, sendText, submitText, cancelText, sendIr, powerOff
  } = useXbox()

  const [tab, setTab] = useState('pad') // pad | sticks | media | type
  const [showConnect, setShowConnect] = useState(true)
  const [stickHint, setStickHint] = useState(false)

  // auto-hide connect when connected
  useEffect(() => {
    if (status.connectionStatus === 'connected') {
      setShowConnect(false)
    } else {
      setShowConnect(true)
    }
  }, [status.connectionStatus])

  // shoulder hold state
  const [held, setHeld] = useState({})

  const press = (btn) => sendButton(btn)
  const hold = (btn, isHold) => {
    setHeld(h => ({ ...h, [btn]: isHold }))
    sendButtonHold(btn, isHold)
  }

  const handleStick = (which, { x, y }) => {
    // map to correct stick: which === 'left' or 'right'
    if (which === 'left') sendSticks({ leftX: x, leftY: y })
    else sendSticks({ rightX: x, rightY: y })
  }

  const quickAction = (btn) => {
    hapticMedium()
    press(btn)
  }

  const isConnected = status.connectionStatus === 'connected'

  return (
    <div className="min-h-[100dvh] w-full max-w-[520px] mx-auto flex flex-col bg-[#0a0a0a] relative">
      {/* Header */}
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-[#0a0a0a]/80 border-b border-white/5">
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
                <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-red-500'} ${wsConnected ? 'shadow-[0_0_6px_rgba(16,185,129,0.6)]' : ''}`} />
                {wsConnected ? `WiFi • ${latency ? `${latency}ms` : '—'}` : 'Offline'} • {isConnected ? (status.inputReady ? 'Ready' : 'Linking…') : 'Idle'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => quickAction('nexus')}
              className="w-9 h-9 rounded-[11px] bg-[#1a1a1a] border border-white/10 flex items-center justify-center active:scale-95 transition"
              title="Xbox button"
            >
              <span className="text-[13px] font-black">◉</span>
            </button>
            <button
              onClick={() => setShowConnect(v => !v)}
              className={`h-9 px-3.5 rounded-[11px] text-xs font-bold border transition active:scale-95 flex items-center gap-1.5 ${isConnected ? 'bg-emerald-500/15 border-emerald-500/20 text-emerald-400' : 'bg-white text-black border-white'}`}
            >
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-black/40'}`} />
              {isConnected ? 'Connected' : 'Connect'}
            </button>
          </div>
        </div>

        {/* Quick bar - always visible, smooth browsing */}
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
              <button
                key={q.id}
                onPointerDown={() => quickAction(q.btn)}
                className="shrink-0 h-8 px-3 rounded-full bg-[#1a1a1a] border border-white/10 text-xs font-semibold flex items-center gap-1 active:bg-[#252525] active:scale-[0.98] transition"
              >
                <span className="text-[11px] opacity-60">{q.icon}</span> {q.label}
              </button>
            ))}
            <button
              onPointerDown={() => { hapticLight(); powerOff() }}
              className="shrink-0 h-8 px-3 rounded-full bg-red-500/10 border border-red-500/20 text-xs font-bold text-red-400 flex items-center gap-1 active:scale-95 transition"
            >
              ⏻ Power
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-3 py-3 pb-6 space-y-3">
        {showConnect && (
          <ConnectionPanel
            status={status}
            consoles={consoles}
            onDiscover={discover}
            onConnect={connect}
            onDisconnect={disconnect}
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
            { id: 'pad', label: 'Pad', sub: 'D-Pad + A/B/X/Y', icon: '🎮' },
            { id: 'sticks', label: 'Sticks', sub: 'Analog • Touch', icon: '🕹️' },
            { id: 'media', label: 'Media', sub: 'Play & TV', icon: '▶️' },
            { id: 'type', label: 'Type', sub: 'Keyboard', icon: '⌨️' },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => { hapticLight(); setTab(t.id) }}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-[11px] transition ${tab === t.id ? 'bg-white text-black shadow' : 'text-white/50 hover:text-white/80'}`}
            >
              <span className="text-[11px] font-black tracking-[0.1em]">{t.label}</span>
              <span className={`text-[10px] font-medium ${tab === t.id ? 'text-black/60' : 'text-white/30'}`}>{t.sub}</span>
            </button>
          ))}
        </div>

        {/* Status banner when input not ready but connected */}
        {isConnected && !status.inputReady && (
          <div className="rounded-[14px] bg-amber-500/10 border border-amber-500/15 px-3 py-2.5 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-amber-500 flex items-center justify-center text-[11px]">…</span>
            <p className="text-xs font-semibold text-amber-200">Linking input… try a button in 2s. If stuck, Rescan.</p>
          </div>
        )}

        {/* PAD TAB */}
        {tab === 'pad' && (
          <div className="space-y-3 animate-[fadeIn_0.2s_ease]">
            {/* Shoulders */}
            <div className="flex gap-2">
              <button
                onPointerDown={() => hold('left', true)}
                onPointerUp={() => hold('left', false)}
                onPointerLeave={() => held.left && hold('left', false)}
                className={`flex-1 h-11 rounded-[12px] border font-black text-xs tracking-[0.12em] transition active:scale-[0.98] ${held.left ? 'bg-xbox border-xbox text-white' : 'bg-[#1e1e1e] border-white/10 text-white/70'}`}
              >
                LB
              </button>
              <button
                onPointerDown={() => hold('right', true)}
                onPointerUp={() => hold('right', false)}
                onPointerLeave={() => held.right && hold('right', false)}
                className={`flex-1 h-11 rounded-[12px] border font-black text-xs tracking-[0.12em] transition active:scale-[0.98] ${held.right ? 'bg-xbox border-xbox text-white' : 'bg-[#1e1e1e] border-white/10 text-white/70'}`}
              >
                RB
              </button>
            </div>

            {/* Main pad */}
            <div className="rounded-[20px] bg-[#111] border border-white/5 p-4">
              <div className="flex items-center justify-between gap-3">
                <DPad onPress={press} onHold={hold} />
                <div className="flex flex-col items-center gap-2">
                  <div className="flex gap-2">
                    <button onPointerDown={() => press('view')} className="w-10 h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 flex items-center justify-center active:bg-[#252525] transition">
                      <span className="text-[10px] font-black tracking-widest">VIEW</span>
                    </button>
                    <button
                      onPointerDown={() => press('nexus')}
                      className="w-12 h-12 rounded-full bg-gradient-to-br from-white to-[#e5e5e5] text-black flex items-center justify-center shadow-[0_4px_12px_rgba(255,255,255,0.25)] active:scale-95 transition border border-black/10"
                    >
                      <span className="text-[16px] font-black">X</span>
                    </button>
                    <button onPointerDown={() => press('menu')} className="w-10 h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 flex items-center justify-center active:bg-[#252525] transition">
                      <span className="text-[10px] font-black tracking-widest">MENU</span>
                    </button>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] font-bold tracking-[0.14em] text-white/30">XBOX ONE</p>
                    <p className="text-[10px] text-white/20">Hold D-Pad to repeat • LB/RB for bumpers</p>
                  </div>
                </div>
                <FaceButtons onPress={press} />
              </div>

              {/* triggers */}
              <div className="flex gap-2 mt-3">
                <button
                  onPointerDown={() => sendSticks({ leftTrigger: 1 })}
                  onPointerUp={() => sendSticks({ leftTrigger: 0 })}
                  onPointerLeave={() => sendSticks({ leftTrigger: 0 })}
                  className="flex-1 h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 text-xs font-bold active:bg-[#252525] transition"
                >
                  LT — pull
                </button>
                <button
                  onPointerDown={() => sendSticks({ rightTrigger: 1 })}
                  onPointerUp={() => sendSticks({ rightTrigger: 0 })}
                  onPointerLeave={() => sendSticks({ rightTrigger: 0 })}
                  className="flex-1 h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 text-xs font-bold active:bg-[#252525] transition"
                >
                  RT — pull
                </button>
              </div>
            </div>

            {/* browsing tips */}
            <div className="rounded-[16px] bg-[#101010] border border-white/5 p-3">
              <p className="text-[11px] font-black tracking-[0.14em] text-white/40">BROWSING TIPS</p>
              <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                <div className="rounded-[12px] bg-[#1a1a1a] p-2.5 border border-white/5">
                  <p className="font-bold">Edge / Apps</p>
                  <p className="text-white/40 leading-relaxed mt-1">D-Pad to move, <b className="text-white/70">A</b> select, <b className="text-white/70">B</b> back. Use Sticks tab for smooth scroll.</p>
                </div>
                <div className="rounded-[12px] bg-[#1a1a1a] p-2.5 border border-white/5">
                  <p className="font-bold">Dashboard</p>
                  <p className="text-white/40 leading-relaxed mt-1"><b className="text-white/70">Hold D-Pad</b> repeats. <b className="text-white/70">View/Menu</b> for options. Nexus for Guide.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STICKS TAB */}
        {tab === 'sticks' && (
          <div className="space-y-3">
            <div className="rounded-[20px] bg-[#111] border border-white/5 p-4">
              <div className="flex justify-between gap-2">
                <Joystick
                  label="L"
                  size={132}
                  color="#107C10"
                  onMove={({ x, y }) => handleStick('left', { x, y })}
                  onEnd={() => handleStick('left', { x: 0, y: 0 })}
                />
                <Joystick
                  label="R"
                  size={132}
                  color="#0078D7"
                  onMove={({ x, y }) => handleStick('right', { x, y })}
                  onEnd={() => handleStick('right', { x: 0, y: 0 })}
                />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  onPointerDown={() => sendSticks({ leftTrigger: 1 })}
                  onPointerUp={() => sendSticks({ leftTrigger: 0 })}
                  className="h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 text-xs font-bold active:bg-[#252525]"
                >
                  LT Hold
                </button>
                <button
                  onPointerDown={() => sendSticks({ rightTrigger: 1 })}
                  onPointerUp={() => sendSticks({ rightTrigger: 0 })}
                  className="h-10 rounded-[12px] bg-[#1e1e1e] border border-white/10 text-xs font-bold active:bg-[#252525]"
                >
                  RT Hold
                </button>
              </div>
              <p className="text-[11px] text-white/25 text-center mt-2">Left stick = scroll / browse • Right stick = secondary nav in games</p>
            </div>

            <Touchpad
              onSwipe={press}
              onTap={() => press('a')}
              onHold={(h) => hold('menu', h)}
            />

            <div className="rounded-[14px] bg-blue-500/10 border border-blue-500/15 p-3 flex gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-blue-500/20 flex items-center justify-center shrink-0">💡</div>
              <p className="text-xs text-blue-200/80 leading-relaxed">
                <b className="text-blue-200">Smooth scrolling:</b> Use Left Stick gently for pixel-precise browsing in Edge/YouTube. Xbox SmartGlass sticks update at 60fps — drag slowly for fine control.
              </p>
            </div>
          </div>
        )}

        {/* MEDIA TAB */}
        {tab === 'media' && (
          <div className="space-y-3">
            <div className="rounded-[20px] bg-[#111] border border-white/5 p-4">
              <MediaControls onMedia={sendMedia} onIr={sendIr} />
            </div>
            <div className="rounded-[16px] bg-[#101010] border border-white/5 p-3">
              <p className="text-[11px] font-black tracking-[0.14em] text-white/40">QUICK ACTIONS</p>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {[
                  ['Guide', 'nexus'], ['Home (dash)', 'a'], ['Search', 'view'], ['Parties', 'menu'],
                ].map(([label, btn]) => (
                  <button key={label} onPointerDown={() => press(btn)} className="h-11 rounded-[12px] bg-[#1a1a1a] border border-white/5 text-sm font-semibold active:bg-[#222] transition">
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TYPE TAB */}
        {tab === 'type' && (
          <Keyboard
            onText={sendText}
            onSubmit={submitText}
            onCancel={cancelText}
            textSessionActive={status.textSessionActive}
          />
        )}

        {/* Footer help */}
        <div className="rounded-[16px] bg-[#0f0f0f] border border-white/5 p-3">
          <p className="text-[11px] font-black tracking-[0.14em] text-white/30">SETUP CHECKLIST</p>
          <ul className="text-xs text-white/40 mt-2 space-y-1.5 leading-relaxed">
            <li className="flex gap-2"><span className="text-emerald-400">✓</span> Xbox and phone on <b className="text-white/60">same Wi-Fi</b> (not guest network)</li>
            <li className="flex gap-2"><span className="text-emerald-400">✓</span> Xbox: <b className="text-white/60">Settings → Devices & connections → Remote features → Enable</b></li>
            <li className="flex gap-2"><span className="text-emerald-400">✓</span> Xbox: <b className="text-white/60">Xbox app preferences → Allow connections from any device</b></li>
            <li className="flex gap-2"><span className="text-white/20">•</span> Keep Z-Remote server running on a PC/Raspberry Pi on same network</li>
          </ul>
        </div>

        <div className="text-center pt-2 pb-1">
          <p className="text-[11px] text-white/20">Z-Remote v1.0 • Open source • Not affiliated with Microsoft • <a href="https://github.com/Dialupghost/Z-Remote" className="underline">GitHub</a></p>
          <p className="text-[11px] text-white/10 mt-1">Built for smoothness: 60fps sticks, hold-repeat D-Pad, haptics, low-latency WS</p>
        </div>
      </main>

      {/* Bottom bar for one-handed use */}
      <div className="sticky bottom-0 bg-[#0a0a0a]/90 backdrop-blur-xl border-t border-white/5 px-3 py-2.5 flex items-center justify-between safe-bottom">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]' : 'bg-white/20'}`} />
          <span className="text-xs font-semibold text-white/70">{isConnected ? (status.connectedConsole?.name || status.connectedConsole?.ip || 'Xbox') : 'Not connected'}</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-white/30 font-mono">{status.activeApp ? 'APP' : isConnected ? 'DASH' : '—'}</span>
        </div>
        <div className="flex gap-1.5">
          <button onPointerDown={() => press('a')} className="w-9 h-9 rounded-full bg-xbox text-white font-black text-sm active:scale-95 transition">A</button>
          <button onPointerDown={() => press('b')} className="w-9 h-9 rounded-full bg-[#D83B01] text-white font-black text-sm active:scale-95 transition">B</button>
        </div>
      </div>

      <style>{`@keyframes fadeIn { from { opacity:0; transform: translateY(4px) } to { opacity:1; transform: translateY(0) } } .safe-bottom { padding-bottom: max(0.625rem, env(safe-area-inset-bottom)); }`}</style>
    </div>
  )
}
