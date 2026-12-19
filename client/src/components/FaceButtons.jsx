import { hapticLight } from '../hooks/useHaptics'

const buttons = [
  { id: 'y', label: 'Y', color: '#FFB900', bg: 'bg-[#FFB900]', pos: 'top' },
  { id: 'x', label: 'X', color: '#0078D7', bg: 'bg-[#0078D7]', pos: 'left' },
  { id: 'b', label: 'B', color: '#E81123', bg: 'bg-[#E81123]', pos: 'right' },
  { id: 'a', label: 'A', color: '#107C10', bg: 'bg-[#107C10]', pos: 'bottom' },
]

export default function FaceButtons({ onPress }) {
  const handle = (id) => {
    hapticLight()
    onPress?.(id)
  }

  return (
    <div className="relative aspect-square w-[min(38vw,168px)] shrink-0">
      <div className="absolute inset-0 rounded-full border border-white/[0.06] bg-[radial-gradient(circle_at_50%_45%,rgba(255,255,255,0.045),rgba(255,255,255,0.01)_65%,transparent_100%)]" />
      <div className="absolute inset-[14%] rounded-full border border-white/[0.035]" />

      {/* Y top */}
      <button
        onClick={() => handle('y')}
        className="absolute left-1/2 -translate-x-1/2 top-[10%] w-[31%] h-[31%] rounded-full bg-[#FFB900] active:scale-90 transition flex items-center justify-center shadow-[0_5px_14px_rgba(0,0,0,0.35)] shadow-[0_4px_12px_rgba(255,185,0,0.35)]"
      >
        <span className="text-[20px] font-black text-black/90">Y</span>
      </button>
      {/* X left */}
      <button
        onClick={() => handle('x')}
        className="absolute top-1/2 -translate-y-1/2 left-[10%] w-[31%] h-[31%] rounded-full bg-[#0078D7] active:scale-90 transition flex items-center justify-center shadow-[0_5px_14px_rgba(0,0,0,0.35)] shadow-[0_4px_12px_rgba(0,120,215,0.35)]"
      >
        <span className="text-[20px] font-black text-white">X</span>
      </button>
      {/* B right */}
      <button
        onClick={() => handle('b')}
        className="absolute top-1/2 -translate-y-1/2 right-[10%] w-[31%] h-[31%] rounded-full bg-[#D83B01] active:scale-90 transition flex items-center justify-center shadow-[0_5px_14px_rgba(0,0,0,0.35)] shadow-[0_4px_12px_rgba(216,59,1,0.35)]"
      >
        <span className="text-[20px] font-black text-white">B</span>
      </button>
      {/* A bottom */}
      <button
        onClick={() => handle('a')}
        className="absolute left-1/2 -translate-x-1/2 bottom-[10%] w-[31%] h-[31%] rounded-full bg-[#107C10] active:scale-90 transition flex items-center justify-center shadow-[0_5px_14px_rgba(0,0,0,0.35)] shadow-[0_4px_12px_rgba(16,124,16,0.4)]"
      >
        <span className="text-[20px] font-black text-white">A</span>
      </button>

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-3 h-3 rounded-full bg-white/10" />
      </div>
    </div>
  )
}
