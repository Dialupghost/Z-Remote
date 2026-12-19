import { useRef, useEffect, useCallback } from 'react'

export default function Joystick({ label = 'L', size = 128, onMove, onEnd, color = '#107C10' }) {
  const containerRef = useRef(null)
  const knobRef = useRef(null)
  const activeRef = useRef(false)
  const rafRef = useRef(null)
  const posRef = useRef({ x: 0, y: 0 })
  const valueRef = useRef({ x: 0, y: 0 })

  const radius = size / 2
  const knobSize = size * 0.38
  const maxDist = radius - knobSize / 2 - 6

  const updateVisual = useCallback(() => {
    if (!knobRef.current) return
    const { x, y } = posRef.current
    knobRef.current.style.transform = `translate(${x}px, ${y}px)`
  }, [])

  const emit = useCallback(() => {
    const { x, y } = valueRef.current
    // Xbox expects Y inverted? In smartglass: leftY positive up, so we send -y screen? Screen y positive down => invert
    // Let's send: leftX = x, leftY = -y
    onMove?.({ x, y: -y, raw: { x, y } })
  }, [onMove])

  // Emit at 60fps while active, otherwise idle
  const loop = useCallback(() => {
    if (activeRef.current) {
      emit()
      rafRef.current = requestAnimationFrame(loop)
    }
  }, [emit])

  const handlePointerMove = useCallback((clientX, clientY) => {
    if (!activeRef.current || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const cx = rect.left + radius
    const cy = rect.top + radius
    let dx = clientX - cx
    let dy = clientY - cy
    const dist = Math.hypot(dx, dy)
    const angle = Math.atan2(dy, dx)
    const clamped = Math.min(dist, maxDist)
    const x = Math.cos(angle) * clamped
    const y = Math.sin(angle) * clamped
    posRef.current = { x, y }
    // normalize -1..1 with deadzone
    let nx = x / maxDist
    let ny = y / maxDist
    const dead = 0.12
    const mag = Math.hypot(nx, ny)
    if (mag < dead) {
      nx = 0; ny = 0
    } else {
      // re-scale after deadzone
      const scale = (mag - dead) / (1 - dead)
      nx = (nx / mag) * scale
      ny = (ny / mag) * scale
      // smooth cubic for finer control near center
      nx = Math.sign(nx) * Math.pow(Math.abs(nx), 1.2)
      ny = Math.sign(ny) * Math.pow(Math.abs(ny), 1.2)
    }
    valueRef.current = { x: nx, y: ny }
    updateVisual()
  }, [maxDist, radius, updateVisual])

  useEffect(() => {
    const onMoveGlobal = (e) => {
      if (!activeRef.current) return
      handlePointerMove(e.clientX, e.clientY)
    }
    const onUpGlobal = () => {
      if (!activeRef.current) return
      activeRef.current = false
      posRef.current = { x: 0, y: 0 }
      valueRef.current = { x: 0, y: 0 }
      updateVisual()
      cancelAnimationFrame(rafRef.current)
      onEnd?.()
      // emit zero
      onMove?.({ x: 0, y: 0, raw: { x: 0, y: 0 } })
      if (navigator.vibrate) navigator.vibrate(10)
    }
    window.addEventListener('pointermove', onMoveGlobal)
    window.addEventListener('pointerup', onUpGlobal)
    window.addEventListener('pointercancel', onUpGlobal)
    return () => {
      window.removeEventListener('pointermove', onMoveGlobal)
      window.removeEventListener('pointerup', onUpGlobal)
      window.removeEventListener('pointercancel', onUpGlobal)
      cancelAnimationFrame(rafRef.current)
    }
  }, [handlePointerMove, onEnd, onMove, updateVisual])

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          e.preventDefault()
          activeRef.current = true
          // capture
          e.currentTarget.setPointerCapture?.(e.pointerId)
          handlePointerMove(e.clientX, e.clientY)
          if (navigator.vibrate) navigator.vibrate(12)
          rafRef.current = requestAnimationFrame(loop)
        }}
        className="relative rounded-full select-none touch-none"
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 30% 30%, #2a2a2a, #141414)`,
          border: '2px solid rgba(255,255,255,0.08)',
          boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.6), 0 4px 16px rgba(0,0,0,0.4)',
        }}
      >
        {/* markings */}
        <div className="absolute inset-[10%] rounded-full border border-white/[0.04]" />
        <div className="absolute top-1/2 left-[12%] right-[12%] h-[1px] bg-white/5" />
        <div className="absolute left-1/2 top-[12%] bottom-[12%] w-[1px] bg-white/5" />

        {/* knob */}
        <div
          ref={knobRef}
          className="absolute left-1/2 top-1/2 w-[44px] h-[44px] rounded-full flex items-center justify-center will-change-transform"
          style={{
            width: knobSize,
            height: knobSize,
            marginLeft: -knobSize / 2,
            marginTop: -knobSize / 2,
            background: `radial-gradient(circle at 35% 30%, ${color}, #0e5a0e)`,
            boxShadow: '0 4px 12px rgba(0,0,0,0.5), inset 0 1px 2px rgba(255,255,255,0.3)',
            transition: activeRef.current ? 'none' : 'transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        >
          <div className="w-[56%] h-[56%] rounded-full border border-white/20 flex items-center justify-center">
            <span className="text-[11px] font-black tracking-widest text-white/90">{label}</span>
          </div>
          {/* grip dots */}
          <div className="absolute inset-0 rounded-full opacity-20" style={{
            background: 'radial-gradient(circle, transparent 40%, rgba(0,0,0,0.6) 100%)'
          }}/>
        </div>

        {/* center dot */}
        <div className="absolute left-1/2 top-1/2 w-1 h-1 -ml-0.5 -mt-0.5 rounded-full bg-white/20" />
      </div>
      <span className="text-[10px] font-bold tracking-[0.16em] text-white/30">{label} STICK</span>
    </div>
  )
}
