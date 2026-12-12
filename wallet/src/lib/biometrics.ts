import { BiometricAuth } from '@aparajita/capacitor-biometric-auth'

/**
 * Fingerprint/face unlock, layered on top of the PIN rather than replacing
 * it: the PIN is what setup and recovery are built around (see
 * useAppLock.ts), and biometrics are just a faster day-to-day way to clear
 * the same lock screen. The plugin has a real web implementation (reports
 * unavailable by default), so nothing here needs a separate native-platform
 * check the way notifications and the deep-link shortcut do.
 */
export async function isBiometricAvailable(): Promise<boolean> {
  try {
    const { isAvailable } = await BiometricAuth.checkBiometry()
    return isAvailable
  } catch {
    return false
  }
}

export async function authenticateWithBiometrics(reason: string): Promise<boolean> {
  try {
    await BiometricAuth.authenticate({
      reason,
      cancelTitle: 'Use PIN instead',
      // A device with no biometry enrolled but a PIN/pattern set can still
      // authenticate that way — friendlier than a hard failure, and no less
      // secure than this app's own PIN screen underneath it.
      allowDeviceCredential: true,
    })
    return true
  } catch {
    // userCancel / systemCancel / the "Use PIN instead" button / lockout /
    // not enrolled: every case falls through to this app's own PIN screen,
    // so the caller never needs to distinguish which one happened.
    return false
  }
}
