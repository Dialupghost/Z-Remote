import { useState, useEffect, useRef } from 'react'
import { hapticLight } from '../hooks/useHaptics'

export default function Keyboard({ onText, onSubmit, onCancel, textSessionActive }) {
  const [text, setText] = useState('')
  const inputRef = useRef(null)

  // When Xbox enters text field, auto-focus
  useEffect(() => {
    if (textSessionActive) {
      inputRef.current?.focus()
    }
  }, [textSessionActive])

  const handleChange = (val) => {
    setText(val)
    onText?.(val)
  }

  return (
    <div className="space-y-3">
      <div className={`ui-card p-4 transition ${textSessionActive ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-[#111] border-white/[0.06]'}`}>
        <div className="flex items-center justify-between mb-2">
          <p className={`text-[11px] font-black tracking-[0.14em] ${textSessionActive ? 'text-emerald-400' : 'text-white/40'}`}>
            {textSessionActive ? '● TEXT FIELD ACTIVE — TYPE BELOW' : 'KEYBOARD — OPEN A TEXT FIELD ON XBOX FIRST'}
          </p>
          {textSessionActive && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
        </div>

        <div className="flex gap-2">
          <input
            ref={inputRef}
            value={text}
            onChange={e => handleChange(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { hapticLight(); onSubmit?.() }
              if (e.key === 'Escape') { onCancel?.(); setText('') }
            }}
            placeholder={textSessionActive ? 'Type here — updates live on TV' : 'Waiting for Xbox text field...'}
            className="flex-1 h-12 px-4 rounded-[12px] bg-white/[0.035] border border-white/[0.08] text-[15px] placeholder:text-white/25 focus:outline-none focus:border-xbox/50 transition"
          />
        </div>

        <div className="flex gap-2 mt-2">
          <button onClick={() => { hapticLight(); onSubmit?.() }} className="flex-1 h-11 rounded-[12px] bg-xbox text-white font-bold text-sm active:scale-[0.98] transition">
            Submit ✓
          </button>
          <button onClick={() => { setText(''); onCancel?.() }} className="flex-1 h-11 rounded-[12px] bg-white/5 border border-white/10 font-bold text-sm active:bg-white/10 transition">
            Cancel
          </button>
          <button onClick={() => { setText(''); handleChange('') }} className="px-4 h-11 rounded-[12px] bg-white/[0.045] border border-white/[0.08] text-sm font-bold">
            Clear
          </button>
        </div>

        <p className="text-[11px] text-white/30 mt-2 leading-relaxed">
          Works instantly in Edge, Store, system search, sign-in. For <b className="text-white/60">YouTube / Netflix</b> apps (own keyboard), hold each letter — Xbox types 1-2 chars/sec.
        </p>
      </div>

      <div className="rounded-[16px] bg-[#111] border border-white/5 p-3">
        <p className="text-[11px] font-bold tracking-[0.14em] text-white/40 mb-2">QUICK PHRASES</p>
        <div className="flex flex-wrap gap-2">
          {['YouTube', 'Netflix', 'Spotify', 'Edge', 'Settings', 'Store', '  ', 'Search'].map(k => (
            <button key={k} onClick={() => { hapticLight(); handleChange(k.trim()); }} className="px-3 py-1.5 rounded-full bg-white/[0.045] border border-white/[0.08] text-xs font-semibold hover:bg-[#252525] transition">
              {k}
            </button>
          ))}
        </div>
      </div>

      {!textSessionActive && (
        <div className="rounded-[14px] bg-blue-500/10 border border-blue-500/15 p-3">
          <p className="text-xs font-semibold text-blue-300">How to start typing:</p>
          <ol className="text-xs text-blue-200/70 mt-1 list-decimal list-inside space-y-1">
            <li>On Xbox, navigate to a search bar (e.g. YouTube → Search) and press <b className="text-blue-200">A</b> so cursor blinks.</li>
            <li>Green dot appears above — then type here.</li>
            <li>Press <b className="text-blue-200">Submit</b> or Xbox <b className="text-blue-200">B</b> to finish.</li>
          </ol>
        </div>
      )}
    </div>
  )
}
