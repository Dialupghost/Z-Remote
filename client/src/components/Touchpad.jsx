import { useRef } from 'react'
import { hapticSelection } from '../hooks/useHaptics'

export default function Touchpad({ onSwipe, onTap, onHold }) {
  const startRef = useRef(null)
  const activeRef = useRef(false)
  const holdTimerRef = useRef(null)
  const longPressRef = useRef(false)

  const threshold = 24

  const handleStart = (e) => {
    if (activeRef.current) return
    activeRef.current = true
    longPressRef.current = false
    startRef.current = { x: e.clientX, y: e.clientY, t: Date.now() }
    holdTimerRef.current = setTimeout(() => {
      if (!activeRef.current) return
      longPressRef.current = true
      hapticSelection()
      onHold?.(true)
    }, 450)
  }

  const handleEnd = (e) => {
    if (!activeRef.current || !startRef.current) return
    activeRef.current = false
    clearTimeout(holdTimerRef.current)
    if (longPressRef.current) {
      longPressRef.current = false
      onHold?.(false)
      startRef.current = null
      return
    }

    const dx = e.clientX - startRef.current.x
    const dy = e.clientY - startRef.current.y
    const dt = Date.now() - startRef.current.t
    const dist = Math.hypot(dx, dy)
    startRef.current = null

    if (dist < 12 && dt < 300) {
      hapticSelection()
      onTap?.()
      return
    }

    const steps = Math.min(8, Math.max(1, Math.round(dist / 60)))
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > threshold) onSwipe?.('right', steps)
      else if (dx < -threshold) onSwipe?.('left', steps)
    } else {
      if (dy > threshold) onSwipe?.('down', steps)
      else if (dy < -threshold) onSwipe?.('up', steps)
    }
  }

  return (
    <div
      onPointerDown={(e) => {
        e.preventDefault()
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
        handleStart(e)
      }}
      onPointerUp={handleEnd}
      onPointerCancel={handleEnd}
      onLostPointerCapture={handleEnd}
      onContextMenu={(e) => e.preventDefault()}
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
        <p className="text-[11px] text-white/40 mt-1">Swipe to navigate • tap for A • hold for menu</p>
      </div>
      <div className="flex gap-2 mt-1">
        <span className="text-[10px] tracking-widest font-bold px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white/40">LONGER SWIPE = MORE STEPS</span>
      </div>
    </div>
  )
}
