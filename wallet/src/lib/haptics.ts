import { Haptics, ImpactStyle } from '@capacitor/haptics'

/**
 * A light tap for "something just saved" moments (quick-add, a confirmed
 * save, a finished import). No-ops on web and on devices without a
 * vibration motor, so callers never need a platform check.
 */
export async function confirmHaptic(): Promise<void> {
  try {
    await Haptics.impact({ style: ImpactStyle.Light })
  } catch {
    // Unsupported platform/device — the visual confirmation already covers it.
  }
}
