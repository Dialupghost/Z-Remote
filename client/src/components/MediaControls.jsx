import { hapticLight } from '../hooks/useHaptics'

export default function MediaControls({ onMedia, onIr }) {
  const btn = (cmd, label, icon, extra = '') => (
    <button
      onPointerDown={() => { hapticLight(); onMedia?.(cmd) }}
      className={`flex flex-col items-center justify-center gap-1 rounded-[16px] bg-[#1e1e1e] border border-white/5 active:bg-[#252525] active:border-white/10 active:scale-[0.98] transition p-3 ${extra}`}
    >
      <span className="text-[18px]">{icon}</span>
      <span className="text-[10px] font-bold tracking-[0.12em] text-white/60">{label}</span>
    </button>
  )

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {btn('rewind', 'REWIND', '⏪')}
        {btn('playpause', 'PLAY / PAUSE', '⏯️', 'bg-xbox border-xbox text-white !text-white')}
        {btn('fast_forward', 'FORWARD', '⏩')}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {btn('stop', 'STOP', '⏹️')}
        {btn('prev_track', 'PREV', '⏮️')}
        {btn('next_track', 'NEXT', '⏭️')}
        {btn('record', 'REC', '●', 'text-red-400')}
      </div>
      <div className="rounded-[16px] bg-[#111] border border-white/5 p-3">
        <p className="text-[11px] font-black tracking-[0.14em] text-white/40 mb-2">TV REMOTE (IR via Xbox)</p>
        <div className="grid grid-cols-3 gap-2">
          <button onPointerDown={() => { hapticLight(); onIr?.('btn.vol_down') }} className="h-12 rounded-[12px] bg-[#1e1e1e] border border-white/5 active:bg-[#252525] transition text-sm font-bold">Vol −</button>
          <button onPointerDown={() => { hapticLight(); onIr?.('btn.vol_mute') }} className="h-12 rounded-[12px] bg-[#1e1e1e] border border-white/5 active:bg-[#252525] transition text-sm font-bold">Mute</button>
          <button onPointerDown={() => { hapticLight(); onIr?.('btn.vol_up') }} className="h-12 rounded-[12px] bg-[#1e1e1e] border border-white/5 active:bg-[#252525] transition text-sm font-bold">Vol +</button>
        </div>
        <p className="text-[11px] text-white/25 mt-2">Requires Xbox OneGuide TV setup. Sends IR blaster commands.</p>
      </div>
    </div>
  )
}
