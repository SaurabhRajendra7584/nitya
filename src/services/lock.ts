import {NativeModules} from 'react-native';
import {getSetting, setSetting} from '../db/database';
import {sha256Hex} from '../utils/sha256';

const KEY = {
  hash: 'lockPinHash',
  salt: 'lockSalt',
  length: 'lockPinLength',
  app: 'lockApp',
  scribe: 'lockScribe',
  biometric: 'lockBiometric',
} as const;

export type LockOption = 'app' | 'scribe' | 'biometric';

export interface LockConfig {
  hasPin: boolean;
  pinLength: number;
  app: boolean;
  scribe: boolean;
  biometric: boolean;
}

/** After this long in the background the lock comes back. */
export const RELOCK_MS = 30_000;
const MAX_TRIES = 5;
const COOL_DOWN_MS = 30_000;

const native: {canUseBiometrics(): Promise<boolean>; authenticate(title: string): Promise<boolean>} | undefined =
  NativeModules.AppLock;

/** Salted and stretched so the stored value can't be reversed by a quick lookup. */
export function hashPin(pin: string, salt: string): string {
  let h = `${salt}:${pin}`;
  for (let i = 0; i < 500; i++) {
    h = sha256Hex(`${h}:${salt}`);
  }
  return h;
}

export async function getLockConfig(): Promise<LockConfig> {
  const [hash, length, app, scribe, biometric] = await Promise.all([
    getSetting(KEY.hash),
    getSetting(KEY.length),
    getSetting(KEY.app),
    getSetting(KEY.scribe),
    getSetting(KEY.biometric),
  ]);
  const hasPin = !!hash;
  return {
    hasPin,
    pinLength: Number(length) || 4,
    app: hasPin && app === '1',
    scribe: hasPin && scribe === '1',
    biometric: hasPin && biometric === '1',
  };
}

export async function setPin(pin: string): Promise<void> {
  const salt = Array.from({length: 16}, () => Math.floor(Math.random() * 16).toString(16)).join('');
  await setSetting(KEY.salt, salt);
  await setSetting(KEY.hash, hashPin(pin, salt));
  await setSetting(KEY.length, String(pin.length));
}

export async function removePin(): Promise<void> {
  for (const k of Object.values(KEY)) {
    await setSetting(k, '');
  }
}

export async function setLockOption(option: LockOption, on: boolean): Promise<void> {
  await setSetting(KEY[option], on ? '1' : '');
}

// ---- Wrong-PIN cool-down (kept in memory; restarting the app does not reset a real lock) ----
let failures = 0;
let blockedUntil = 0;

export function lockBlockedFor(now = Date.now()): number {
  return Math.max(0, blockedUntil - now);
}

/** Checks a PIN. After 5 wrong tries in a row, further tries are refused for 30 seconds. */
export async function verifyPin(pin: string): Promise<boolean> {
  if (lockBlockedFor() > 0) {
    return false;
  }
  const [hash, salt] = await Promise.all([getSetting(KEY.hash), getSetting(KEY.salt)]);
  const ok = !!hash && hashPin(pin, salt ?? '') === hash;
  if (ok) {
    failures = 0;
  } else if (++failures >= MAX_TRIES) {
    failures = 0;
    blockedUntil = Date.now() + COOL_DOWN_MS;
  }
  return ok;
}

// ---- Session state ----
let scribeUnlocked = false;
let backgroundAt = 0;
const listeners = new Set<() => void>();

export function isScribeUnlocked(): boolean {
  return scribeUnlocked;
}

export function setScribeUnlocked(v: boolean): void {
  scribeUnlocked = v;
  listeners.forEach(l => l());
}

export function onLockChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function noteBackground(): void {
  backgroundAt = Date.now();
}

/** True when the app has been away long enough that locks should come back. */
export function shouldRelock(now = Date.now()): boolean {
  const away = backgroundAt > 0 && now - backgroundAt > RELOCK_MS;
  backgroundAt = 0;
  return away;
}

export async function biometricsAvailable(): Promise<boolean> {
  try {
    return (await native?.canUseBiometrics()) ?? false;
  } catch {
    return false;
  }
}

export async function unlockWithBiometrics(title: string): Promise<boolean> {
  try {
    return (await native?.authenticate(title)) ?? false;
  } catch {
    return false;
  }
}
