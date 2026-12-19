import { useRef } from 'react'
import { hapticLight, hapticSelection } from '../hooks/useHaptics'

export default function DPad({ onPress, onHold }) {
  const holdTimers = useRef({})
  const repeatTimers = useRef({})
  const safetyTimers = useRef({})
  const activeDirections = useRef(new Set())

  const startHold = (dir) => {
    if (activeDirections.current.has(dir)) return
    activeDirections.current.add(dir)
    hapticSelection()
    onPress?.(dir)
    if (onHold) onHold(dir, true)

    // Repeat while held, but stop even if Android loses the pointer-up event.
    holdTimers.current[dir] = setTimeout(() => {
      if (!activeDirections.current.has(dir)) return
      repeatTimers.current[dir] = setInterval(() => {
        hapticLight()
        onPress?.(dir)
      }, 120)
    }, 400)
    safetyTimers.current[dir] = setTimeout(() => endHold(dir), 8000)
  }

  const endHold = (dir) => {
    if (!activeDirections.current.has(dir)) return
    activeDirections.current.delete(dir)
    clearTimeout(holdTimers.current[dir])
    clearInterval(repeatTimers.current[dir])
    clearTimeout(safetyTimers.current[dir])
    if (onHold) onHold(dir, false)
  }

  const Btn = ({ dir, icon, className = '' }) => (
    <button
      onPointerDown={(e) => {
        e.preventDefault()
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
        startHold(dir)
      }}
      onPointerUp={() => endHold(dir)}
      onLostPointerCapture={() => endHold(dir)}
      onPointerCancel={() => endHold(dir)}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative flex items-center justify-center bg-gradient-to-br from-[#202722] to-[#131714] active:from-[#26372a] active:to-[#17251a] border border-white/[0.08] active:border-emerald-400/30 text-white/85 transition select-none touch-none ${className}`}
      aria-label={dir}
    >
      <span className="text-[18px] leading-none drop-shadow">{icon}</span>
    </button>
  )

  return (
    <div className="relative aspect-square w-[min(38vw,168px)] shrink-0">
      {/* cross shape with center */}
      <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 gap-[2px]">
        <div className="bg-transparent" />
        <Btn dir="up" icon="▲" className="rounded-t-[14px] active:scale-[0.97]" />
        <div className="bg-transparent" />

        <Btn dir="left" icon="◀" className="rounded-l-[14px] active:scale-[0.97]" />
        <div className="bg-[#181818] border border-white/5 rounded-[6px] flex items-center justify-center">
          <div className="w-2 h-2 rounded-full bg-white/20" />
        </div>
        <Btn dir="right" icon="▶" className="rounded-r-[14px] active:scale-[0.97]" />

        <div className="bg-transparent" />
        <Btn dir="down" icon="▼" className="rounded-b-[14px] active:scale-[0.97]" />
        <div className="bg-transparent" />
      </div>

      {/* diagonal hit areas (invisible) */}
      <button
        onClick={() => { hapticLight(); onPress?.('up'); onPress?.('left') }}
        className="absolute top-1 left-1 w-[32%] h-[32%] rounded-tl-[18px]"
        aria-label="up-left"
      />
      <button
        onClick={() => { hapticLight(); onPress?.('up'); onPress?.('right') }}
        className="absolute top-1 right-1 w-[32%] h-[32%] rounded-tr-[18px]"
        aria-label="up-right"
      />
      <button
        onClick={() => { hapticLight(); onPress?.('down'); onPress?.('left') }}
        className="absolute bottom-1 left-1 w-[32%] h-[32%] rounded-bl-[18px]"
        aria-label="down-left"
      />
      <button
        onClick={() => { hapticLight(); onPress?.('down'); onPress?.('right') }}
        className="absolute bottom-1 right-1 w-[32%] h-[32%] rounded-br-[18px]"
        aria-label="down-right"
      />
    </div>
  )
}
