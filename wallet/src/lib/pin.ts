// PBKDF2-SHA256 PIN hashing via Web Crypto (available in both the browser and
// the Capacitor WebView, since the app is only ever served over https). The
// lock only guards against casual glances at the screen — see LockScreen's
// own doc comment for the honest limit of what a client-only PIN can promise.
const ITERATIONS = 150_000
const HASH_BITS = 256

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function fromHex(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

export function generateSalt(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(16)).buffer)
}

async function derive(pin: string, saltHex: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  )

  // .slice() copies onto a plain, non-shared ArrayBuffer — deriveBits' typed
  // salt param rejects the SharedArrayBuffer-compatible type Uint8Array
  // carries by default.
  const salt = fromHex(saltHex).slice().buffer
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    HASH_BITS,
  )

  return toHex(bits)
}

export async function hashPin(pin: string): Promise<{ hash: string; salt: string }> {
  const salt = generateSalt()
  return { hash: await derive(pin, salt), salt }
}

export async function verifyPin(pin: string, hash: string, salt: string): Promise<boolean> {
  const candidate = await derive(pin, salt)
  return timingSafeEqual(candidate, hash)
}

// Plain `===` on a hex hash short-circuits at the first mismatched
// character, which leaks timing information about the correct hash. Not a
// realistic attack surface for a local single-user app, but free to close.
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}
