import { useRef } from 'react'
import { hapticLight, hapticSelection } from '../hooks/useHaptics'

export default function DPad({ onPress, onHold }) {
  const holdTimers = useRef({})
  const repeatTimers = useRef({})

  const startHold = (dir) => {
    hapticSelection()
    onPress?.(dir)
    if (onHold) onHold(dir, true)

    // after 400ms start repeating every 120ms
    holdTimers.current[dir] = setTimeout(() => {
      repeatTimers.current[dir] = setInterval(() => {
        hapticLight()
        onPress?.(dir)
      }, 120)
    }, 400)
  }

  const endHold = (dir) => {
    clearTimeout(holdTimers.current[dir])
    clearInterval(repeatTimers.current[dir])
    if (onHold) onHold(dir, false)
  }

  const Btn = ({ dir, icon, className = '' }) => (
    <button
      onPointerDown={(e) => { e.preventDefault(); startHold(dir) }}
      onPointerUp={() => endHold(dir)}
      onPointerLeave={() => endHold(dir)}
      onPointerCancel={() => endHold(dir)}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative flex items-center justify-center bg-[#1e1e1e] active:bg-[#2a2a2a] border border-white/10 active:border-xbox/40 text-white transition select-none touch-manipulation ${className}`}
      aria-label={dir}
    >
      <span className="text-[18px] leading-none drop-shadow">{icon}</span>
    </button>
  )

  return (
    <div className="relative w-[168px] h-[168px] shrink-0">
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
        onPointerDown={() => { hapticLight(); onPress?.('up'); onPress?.('left') }}
        className="absolute top-1 left-1 w-[46px] h-[46px] rounded-tl-[18px]"
        aria-label="up-left"
      />
      <button
        onPointerDown={() => { hapticLight(); onPress?.('up'); onPress?.('right') }}
        className="absolute top-1 right-1 w-[46px] h-[46px] rounded-tr-[18px]"
        aria-label="up-right"
      />
      <button
        onPointerDown={() => { hapticLight(); onPress?.('down'); onPress?.('left') }}
        className="absolute bottom-1 left-1 w-[46px] h-[46px] rounded-bl-[18px]"
        aria-label="down-left"
      />
      <button
        onPointerDown={() => { hapticLight(); onPress?.('down'); onPress?.('right') }}
        className="absolute bottom-1 right-1 w-[46px] h-[46px] rounded-br-[18px]"
        aria-label="down-right"
      />
    </div>
  )
}
