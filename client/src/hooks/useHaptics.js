export function vibrate(pattern = 20) {
  if ('vibrate' in navigator) {
    try { navigator.vibrate(pattern) } catch {}
  }
}
export function hapticLight() { vibrate(15) }
export function hapticMedium() { vibrate(30) }
export function hapticHeavy() { vibrate([30, 20, 30]) }
export function hapticSelection() { vibrate(10) }
