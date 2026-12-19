import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

const isNative = Capacitor.isNativePlatform()

export async function vibrate(pattern = 20) {
  // Web fallback
  if ('vibrate' in navigator && !isNative) {
    try { navigator.vibrate(pattern) } catch {}
    return
  }
  if (isNative) {
    try { await Haptics.impact({ style: ImpactStyle.Light }) } catch {}
  }
}
export function hapticLight() {
  if (isNative) { Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}) }
  else vibrate(15)
}
export function hapticMedium() {
  if (isNative) { Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {}) }
  else vibrate(30)
}
export function hapticHeavy() {
  if (isNative) { Haptics.notification({ type: NotificationType.Success }).catch(() => {}) }
  else vibrate([30, 20, 30])
}
export function hapticSelection() {
  if (isNative) { Haptics.selectionChanged().catch(() => {}) }
  else vibrate(10)
}
export function hapticError() {
  if (isNative) { Haptics.notification({ type: NotificationType.Error }).catch(() => {}) }
  else vibrate([40,30,40])
}
