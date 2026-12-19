import { useRef } from 'react'
import { hapticSelection } from '../hooks/useHaptics'

export default function Touchpad({ onSwipe, onTap, onHold }) {
  const startRef = useRef(null)
  const activeRef = useRef(false)

  const threshold = 24

  const handleStart = (e) => {
    activeRef.current = true
    const t = e.touches ? e.touches[0] : e
    startRef.current = { x: t.clientX, y: t.clientY, t: Date.now() }
  }

  const handleEnd = (e) => {
    if (!activeRef.current || !startRef.current) return
    activeRef.current = false
    const t = e.changedTouches ? e.changedTouches[0] : e
    const dx = t.clientX - startRef.current.x
    const dy = t.clientY - startRef.current.y
    const dt = Date.now() - startRef.current.t
    const dist = Math.hypot(dx, dy)

    if (dist < 12 && dt < 300) {
      hapticSelection()
      onTap?.()
      return
    }

    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > threshold) onSwipe?.('right')
      else if (dx < -threshold) onSwipe?.('left')
    } else {
      if (dy > threshold) onSwipe?.('down')
      else if (dy < -threshold) onSwipe?.('up')
    }
  }

  return (
    <div
      onTouchStart={handleStart}
      onTouchEnd={handleEnd}
      onMouseDown={handleStart}
      onMouseUp={handleEnd}
      className="relative w-full h-[220px] rounded-[20px] bg-gradient-to-br from-[#1e1e1e] to-[#121212] border border-white/10 overflow-hidden select-none touch-none flex flex-col items-center justify-center gap-3 active:border-xbox/30 transition"
    >
      <div className="absolute inset-0 opacity-[0.04]" style={{
        backgroundImage: `linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)`,
        backgroundSize: '24px 24px'
      }}/>
      <div className="w-12 h-12 rounded-[14px] bg-white/5 border border-white/10 flex items-center justify-center">
        <span className="text-xl">◍</span>
      </div>
      <div className="text-center">
        <p className="text-[13px] font-semibold tracking-wide text-white/90">TOUCHPAD</p>
        <p className="text-[11px] text-white/40 mt-1">Swipe to navigate • Tap for A • Long press for menu</p>
      </div>
      <div className="flex gap-2 mt-1">
        <span className="text-[10px] tracking-widest font-bold px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white/40">SMOOTH • 60 FPS</span>
      </div>
    </div>
  )
}
