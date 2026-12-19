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
    <div className="app-shell min-h-[100dvh] w-full max-w-[560px] mx-auto flex flex-col relative">
      {/* Offline banner */}
      {isOffline && (
        <div className="sticky top-0 z-30 bg-red-600 text-white text-xs font-bold text-center py-1.5">Offline — check WiFi (must be same as Xbox)</div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#090b0a]/85 backdrop-blur-2xl">
        <div className="flex items-center justify-between px-4 pt-3 pb-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] border border-emerald-300/15 bg-gradient-to-br from-[#19a329] to-[#0b5a15] shadow-[0_8px_24px_rgba(16,124,16,0.24)]">
              <span className="text-[19px] font-black tracking-tight text-white">Z</span>
            </div>
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 text-[17px] font-bold tracking-tight leading-none">
                Z-Remote <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-1 text-[8px] font-bold tracking-[0.15em] text-white/45">XBOX</span>
              </h1>
              <p className="mt-1.5 flex items-center gap-1.5 truncate text-[10px] font-medium tracking-wide text-white/40">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${isConnected ? status.inputReady ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]' : 'bg-amber-400 animate-pulse' : wsConnected ? 'bg-emerald-400' : 'bg-white/25'}`} />
                {isNative && supportsNative ? `${mode === 'native' ? 'DIRECT LINK' : 'SERVER LINK'}${isConnected ? (status.inputReady ? '  ·  READY' : '  ·  LINKING') : ''}` : wsConnected ? `WI-FI  ·  ${latency ? `${latency} ms` : 'CONNECTED'}` : 'NOT CONNECTED'}
              </p>
            </div>
          </div>
          <div className="ml-3 flex shrink-0 items-center gap-2">
            <button onClick={() => quickAction('nexus')} className="ui-icon-button h-10 w-10" title="Xbox button" aria-label="Xbox button">
              <span className="text-[15px] font-black">X</span>
            </button>
            <button onClick={() => setShowConnect(v => !v)}
              className={`flex h-10 items-center gap-2 rounded-[13px] border px-3 text-[11px] font-bold transition active:scale-95 ${isConnected ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' : 'border-white/[0.1] bg-white/[0.06] text-white/85 hover:bg-white/[0.1]'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-white/35'}`} />
              {isConnected ? (status.inputReady ? 'Ready' : 'Linking') : 'Connect'}
            </button>
          </div>
        </div>

        {/* Quick bar - always visible */}
        <div className="px-4 pb-3">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
            {[
              { id: 'guide', label: 'Guide', btn: 'nexus', icon: '⌘' },
              { id: 'select', label: 'Select', btn: 'a', icon: 'A' },
              { id: 'view', label: 'View', btn: 'view', icon: '▭' },
              { id: 'menu', label: 'Menu', btn: 'menu', icon: '☰' },
              { id: 'up', label: 'Up', btn: 'up', icon: '↑' },
              { id: 'down', label: 'Down', btn: 'down', icon: '↓' },
              { id: 'back', label: 'Back', btn: 'b', icon: '↩' },
            ].map(q => (
              <button key={q.id} onClick={() => quickAction(q.btn)}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] px-3.5 text-[11px] font-semibold text-white/75 transition hover:bg-white/[0.07] active:scale-[0.97] active:bg-emerald-500/15">
                <span className="text-[11px] opacity-60">{q.icon}</span> {q.label}
              </button>
            ))}
            <button onClick={() => { hapticLight(); powerOff() }}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-red-400/15 bg-red-400/[0.07] px-3.5 text-[11px] font-semibold text-red-300 transition hover:bg-red-400/[0.12] active:scale-95">⏻ Power</button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[520px] flex-1 flex-col gap-4 px-4 pb-28 pt-4">
        {showTips && (
          <div className="flex items-start justify-between gap-3 rounded-[18px] border border-amber-300/15 bg-amber-300/[0.07] p-3.5">
            <div className="flex gap-2.5">
              <span className="mt-0.5 text-amber-300">ⓘ</span>
              <p className="text-[11px] leading-relaxed text-amber-100/75">Allow connections on Xbox: <b className="text-amber-100">Settings → Devices & connections → Remote features → Allow from any device</b>.</p>
            </div>
            <button onClick={() => { localStorage.setItem('zremote_has_seen_tips','1'); setShowTips(false) }} aria-label="Dismiss setup tip" className="ui-icon-button h-7 w-7 shrink-0 rounded-full text-xs">✕</button>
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
          <div className="ui-card-muted flex items-center justify-between p-3">
            <p className="text-sm font-semibold">Connect your Xbox to start browsing</p>
            <button onClick={() => setShowConnect(true)} className="h-8 px-3 rounded-full bg-white text-black text-xs font-bold">Open</button>
          </div>
        )}

        {/* Primary control modes */}
        <div role="tablist" aria-label="Controller modes" className="grid grid-cols-4 gap-1 rounded-[18px] border border-white/[0.06] bg-[#101311]/90 p-1.5 shadow-inner shadow-black/20">
          {[
            { id: 'pad', label: 'Controller', icon: '⌘' },
            { id: 'sticks', label: 'Touch', icon: '◎' },
            { id: 'media', label: 'Media', icon: '▶' },
            { id: 'type', label: 'Keyboard', icon: '⌨' },
          ].map(t => (
            <button key={t.id} id={`tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls="panel-${t.id}" tabIndex={tab === t.id ? 0 : -1} onClick={() => { hapticLight(); setTab(t.id) }}
              className={`flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-[13px] transition duration-150 ${tab === t.id ? 'bg-[#1b241d] text-emerald-300 shadow-[0_4px_14px_rgba(0,0,0,0.25)] ring-1 ring-emerald-400/15' : 'text-white/40 hover:bg-white/[0.035] hover:text-white/75'}`}>
              <span className="text-[15px] leading-none">{t.icon}</span>
              <span className="text-[10px] font-semibold tracking-wide">{t.label}</span>
            </button>
          ))}
        </div>

        {isConnected && !status.inputReady && (
          <div className="flex items-center gap-2.5 rounded-[17px] border border-amber-400/15 bg-amber-400/[0.07] px-3.5 py-3">
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-amber-200/20 border-t-amber-300" />
            <p className="text-[11px] font-medium leading-relaxed text-amber-100/80">{status.lastError || 'Opening the Xbox input channel…'}</p>
          </div>
        )}

        {tab === 'pad' && (
          <div id="panel-pad" role="tabpanel" aria-labelledby="tab-pad" className="space-y-4 animate-[fadeIn_0.2s_ease]">
            <div className="flex gap-2">
              <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; hold('left', true) }} onPointerUp={() => hold('left', false)} onPointerCancel={() => hold('left', false)} onLostPointerCapture={() => hold('left', false)}
                className={`flex-1 h-11 rounded-[14px] border text-[11px] font-bold tracking-[0.14em] transition active:scale-[0.98] ${held.left ? 'border-emerald-300/25 bg-emerald-500/20 text-emerald-200' : 'border-white/[0.08] bg-white/[0.035] text-white/65'}`}>LB</button>
              <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; hold('right', true) }} onPointerUp={() => hold('right', false)} onPointerCancel={() => hold('right', false)} onLostPointerCapture={() => hold('right', false)}
                className={`flex-1 h-11 rounded-[14px] border text-[11px] font-bold tracking-[0.14em] transition active:scale-[0.98] ${held.right ? 'border-emerald-300/25 bg-emerald-500/20 text-emerald-200' : 'border-white/[0.08] bg-white/[0.035] text-white/65'}`}>RB</button>
            </div>
            <div className="ui-card p-4">
              <div className="mb-3 flex items-center justify-center gap-2.5">
                <button onClick={() => press('view')} aria-label="View" className="ui-icon-button h-11 min-w-[54px] px-3 text-[9px] font-bold tracking-[0.14em]">VIEW</button>
                <button onClick={() => press('nexus')} aria-label="Xbox guide" className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-gradient-to-br from-[#f8fff8] to-[#a8b3a9] text-[16px] font-black text-[#0c160d] shadow-[0_5px_18px_rgba(255,255,255,0.12)] transition active:scale-95">X</button>
                <button onClick={() => press('menu')} aria-label="Menu" className="ui-icon-button h-11 min-w-[54px] px-3 text-[9px] font-bold tracking-[0.14em]">MENU</button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <DPad onPress={press} onHold={hold} />
                <FaceButtons onPress={press} />
              </div>
              <p className="mt-3 text-center text-[9px] font-medium tracking-[0.12em] text-white/30">HOLD DIRECTIONS TO REPEAT <span className="mx-1 text-white/15">•</span> A TO SELECT</p>
              <div className="mt-3 flex gap-2">
                <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; throttledSticks({ leftTrigger: 1 }) }} onPointerUp={() => throttledSticks({ leftTrigger: 0 })} onPointerCancel={() => throttledSticks({ leftTrigger: 0 })} onLostPointerCapture={() => throttledSticks({ leftTrigger: 0 })} className="flex-1 h-11 rounded-[14px] border border-white/[0.08] bg-white/[0.035] text-[11px] font-semibold tracking-wide text-white/65 transition active:border-emerald-400/20 active:bg-emerald-400/[0.08]">LT — pull</button>
                <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; throttledSticks({ rightTrigger: 1 }) }} onPointerUp={() => throttledSticks({ rightTrigger: 0 })} onPointerCancel={() => throttledSticks({ rightTrigger: 0 })} onLostPointerCapture={() => throttledSticks({ rightTrigger: 0 })} className="flex-1 h-11 rounded-[14px] border border-white/[0.08] bg-white/[0.035] text-[11px] font-semibold tracking-wide text-white/65 transition active:border-emerald-400/20 active:bg-emerald-400/[0.08]">RT — pull</button>
              </div>
            </div>
            <div className="ui-card-muted p-3">
              <p className="text-[11px] font-black tracking-[0.14em] text-white/40">BROWSING TIPS</p>
              <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                <div className="rounded-[14px] border border-white/[0.06] bg-white/[0.025] p-3"><p className="font-bold">Edge / Apps</p><p className="text-white/40 leading-relaxed mt-1">D-Pad to move, <b className="text-white/70">A</b> select, <b className="text-white/70">B</b> back. Sticks for smooth scroll.</p></div>
                <div className="rounded-[14px] border border-white/[0.06] bg-white/[0.025] p-3"><p className="font-bold">Dashboard</p><p className="text-white/40 leading-relaxed mt-1"><b className="text-white/70">Hold D-Pad</b> repeats. <b className="text-white/70">View/Menu</b> for options.</p></div>
              </div>
            </div>
          </div>
        )}

        {tab === 'sticks' && (
          <div id="panel-sticks" role="tabpanel" aria-labelledby="tab-sticks" className="space-y-3">
            <div className="ui-card p-4">
              <div className="flex justify-between gap-2">
                <Joystick label="L" size={132} color="#107C10" onMove={({ x, y }) => handleStick('left', { x, y })} onEnd={() => handleStick('left', { x: 0, y: 0 })} />
                <Joystick label="R" size={132} color="#0078D7" onMove={({ x, y }) => handleStick('right', { x, y })} onEnd={() => handleStick('right', { x: 0, y: 0 })} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; throttledSticks({ leftTrigger: 1 }) }} onPointerUp={() => throttledSticks({ leftTrigger: 0 })} onPointerCancel={() => throttledSticks({ leftTrigger: 0 })} onLostPointerCapture={() => throttledSticks({ leftTrigger: 0 })} className="h-11 rounded-[14px] border border-white/[0.08] bg-white/[0.035] text-[11px] font-semibold tracking-wide text-white/65 transition active:border-emerald-400/20 active:bg-emerald-400/[0.08]">LT Hold</button>
                <button onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}; throttledSticks({ rightTrigger: 1 }) }} onPointerUp={() => throttledSticks({ rightTrigger: 0 })} onPointerCancel={() => throttledSticks({ rightTrigger: 0 })} onLostPointerCapture={() => throttledSticks({ rightTrigger: 0 })} className="h-11 rounded-[14px] border border-white/[0.08] bg-white/[0.035] text-[11px] font-semibold tracking-wide text-white/65 transition active:border-emerald-400/20 active:bg-emerald-400/[0.08]">RT Hold</button>
              </div>
              <p className="text-[11px] text-white/25 text-center mt-2">Left = scroll • Right = secondary — 60fps, keep phone awake</p>
            </div>
            <Touchpad onSwipe={press} onTap={() => press('a')} onHold={(h) => hold('menu', h)} />
            <div className="rounded-[18px] border border-sky-400/10 bg-sky-400/[0.055] p-3.5 flex gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-blue-500/20 flex items-center justify-center shrink-0">💡</div>
              <p className="text-xs text-blue-200/80 leading-relaxed"><b className="text-blue-200">Smooth:</b> Drag slowly for pixel-precise Edge/YouTube. Haptics + 32ms throttle keeps Xbox happy.</p>
            </div>
          </div>
        )}

        {tab === 'media' && (
          <div id="panel-media" role="tabpanel" aria-labelledby="tab-media" className="space-y-3">
            <div className="ui-card p-4"><MediaControls onMedia={sendMedia} onIr={sendIr} /></div>
            <div className="ui-card-muted p-3">
              <p className="text-[11px] font-black tracking-[0.14em] text-white/40">QUICK ACTIONS</p>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {[['Guide','nexus'],['Home','a'],['Search','view'],['Parties','menu']].map(([label, btn]) => (
                  <button key={label} onClick={() => press(btn)} className="h-11 rounded-[14px] border border-white/[0.07] bg-white/[0.035] text-sm font-semibold text-white/75 transition hover:bg-white/[0.07] active:scale-[0.98]">{label}</button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'type' && <div id="panel-type" role="tabpanel" aria-labelledby="tab-type"><Keyboard onText={sendText} onSubmit={submitText} onCancel={cancelText} textSessionActive={status.textSessionActive} /></div>}

        <details className="ui-card-muted p-3.5">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-semibold text-white/55">
            <span>Setup & connection tips</span><span className="text-white/30">⌄</span>
          </summary>
          <ul className="mt-3 space-y-2 text-[11px] leading-relaxed text-white/45">
            <li className="flex gap-2"><span className="text-emerald-400">✓</span> Phone & Xbox on <b className="text-white/60">same Wi-Fi</b> (not guest)</li>
            <li className="flex gap-2"><span className="text-emerald-400">✓</span> Xbox: <b className="text-white/60">Settings → Devices & connections → Remote features → Enable ON</b></li>
            <li className="flex gap-2"><span className="text-emerald-400">✓</span> Xbox: <b className="text-white/60">Xbox app preferences → Allow from any device</b></li>
            {isNative && <li className="flex gap-2"><span className="text-blue-400">✓</span> Keep phone awake for reliable Direct-mode control — no PC needed</li>}
            {!isNative && <li className="flex gap-2"><span className="text-white/20">•</span> Web/PWA: keep Node server running on PC/Pi on the same network, or use Direct mode on Android</li>}
          </ul>
        </details>

        <div className="text-center pt-2 pb-1">
          <p className="text-[11px] text-white/20">Z-Remote v1.1 • Direct + Server • <a href="https://github.com/Dialupghost/Z-Remote" className="underline">GitHub</a></p>
          <p className="text-[11px] text-white/10 mt-1">60fps sticks • hold-repeat D-Pad • haptics • heartbeat • keep-awake • auto-reconnect</p>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.07] bg-[#090b0a]/88 backdrop-blur-2xl">
        <div className="safe-bottom mx-auto flex w-full max-w-[560px] items-center justify-between gap-3 px-4 py-2.5">
          <div role="status" aria-live="polite" className="flex min-w-0 items-center gap-2.5">
            <div className={`h-2 w-2 shrink-0 rounded-full ${isConnected ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]' : 'bg-white/20'}`} />
            <span className="truncate text-xs font-semibold text-white/70">{isConnected ? (status.connectedConsole?.name || status.connectedConsole?.ip || 'Xbox') : status.connectionStatus === 'connecting' ? 'Connecting…' : 'Not connected'}</span>
            {isConnected && <span className="rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-mono text-white/35">{status.activeApp ? 'APP' : 'DASH'}</span>}
            {isNative && <span className="rounded-full border border-xbox/30 bg-xbox/20 px-1.5 py-0.5 text-[10px] font-bold text-xbox">{mode.toUpperCase()}</span>}
          </div>
          {!isConnected ? (
            <button onClick={() => setShowConnect(true)} disabled={status.connectionStatus === 'connecting'} className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-emerald-500 px-4 text-xs font-bold text-white shadow-[0_4px_14px_rgba(16,124,16,0.24)] transition hover:bg-emerald-400 active:scale-95 disabled:opacity-60">
              {status.connectionStatus === 'connecting' ? 'Connecting…' : 'Connect Xbox'} <span aria-hidden="true">→</span>
            </button>
          ) : (
            <div className="flex shrink-0 gap-2">
              <button onClick={() => press('b')} aria-label="Back" className="h-10 min-w-10 rounded-full border border-white/[0.08] bg-white/[0.055] px-3 text-[11px] font-bold text-white/80 transition active:scale-95">B</button>
              <button onClick={() => press('a')} aria-label="Select" className="h-10 min-w-10 rounded-full border border-emerald-300/20 bg-gradient-to-br from-emerald-500 to-emerald-700 px-3 text-[11px] font-bold text-white shadow-[0_4px_12px_rgba(16,124,16,0.2)] transition active:scale-95">A</button>
            </div>
          )}
        </div>
      </div>

      <style>{`@keyframes fadeIn { from { opacity:0; transform: translateY(4px) } to { opacity:1; transform: translateY(0) } } .safe-bottom { padding-bottom: max(0.625rem, env(safe-area-inset-bottom)); }`}</style>
    </div>
  )
}
