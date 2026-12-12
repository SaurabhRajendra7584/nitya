import { useCallback, useEffect, useState } from 'react'
import { hashPin, verifyPin } from '../lib/pin'

const HASH_KEY = 'expense-tracker:lock-hash'
const SALT_KEY = 'expense-tracker:lock-salt'

function readLock(): { hash: string; salt: string } | null {
  try {
    const hash = window.localStorage.getItem(HASH_KEY)
    const salt = window.localStorage.getItem(SALT_KEY)
    return hash && salt ? { hash, salt } : null
  } catch {
    return null
  }
}

export function isLockEnabled(): boolean {
  return readLock() !== null
}

export async function setPin(pin: string): Promise<void> {
  const { hash, salt } = await hashPin(pin)
  window.localStorage.setItem(HASH_KEY, hash)
  window.localStorage.setItem(SALT_KEY, salt)
}

/** Removing the stored hash is the only "forgot PIN" recovery — see LockScreen. */
export function clearPin(): void {
  window.localStorage.removeItem(HASH_KEY)
  window.localStorage.removeItem(SALT_KEY)
  clearBiometricEnabled()
}

export async function checkPin(pin: string): Promise<boolean> {
  const stored = readLock()
  if (!stored) return true
  return verifyPin(pin, stored.hash, stored.salt)
}

const BIOMETRIC_KEY = 'expense-tracker:biometric-enabled'

/**
 * Biometric unlock is a layer on top of the PIN, never a substitute for it —
 * there's no separate "recovery" story for it, so it can't be the only thing
 * standing between a locked phone and the data. Turning off the PIN turns
 * this off too (clearBiometricEnabled, above), so it can never be left
 * dangling in a state where it's "on" but there's no PIN to fall back to.
 */
export function isBiometricEnabled(): boolean {
  try {
    return window.localStorage.getItem(BIOMETRIC_KEY) === '1'
  } catch {
    return false
  }
}

export function setBiometricEnabled(enabled: boolean): void {
  try {
    if (enabled) window.localStorage.setItem(BIOMETRIC_KEY, '1')
    else window.localStorage.removeItem(BIOMETRIC_KEY)
  } catch {
    // Non-fatal — worst case biometric unlock silently doesn't stick.
  }
}

function clearBiometricEnabled(): void {
  try {
    window.localStorage.removeItem(BIOMETRIC_KEY)
  } catch {
    // Non-fatal.
  }
}

/**
 * Whether the app should currently show the lock screen. A PIN protects the
 * screen, not the data — IndexedDB itself isn't encrypted by this — so it
 * locks the instant the app is backgrounded (no grace period) rather than
 * trying to balance security against convenience.
 *
 * `isLockEnabled()` is re-read from localStorage at the moment of each
 * visibility change rather than cached in state, so turning the lock on or
 * off elsewhere in the same session (Account → App lock) takes effect
 * immediately without needing a reload to "notice" the change.
 */
export function useAppLock(): {
  isLocked: boolean
  unlock: () => void
} {
  // Locked by default whenever a PIN exists, so a killed-and-relaunched app
  // (the normal case on Android) always re-prompts.
  const [isLocked, setIsLocked] = useState(isLockEnabled)

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden' && isLockEnabled()) {
        setIsLocked(true)
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])

  const unlock = useCallback(() => setIsLocked(false), [])

  return { isLocked, unlock }
}
