import { useEffect, useRef, useState } from 'react'
import { Delete, Fingerprint, LockKeyhole } from 'lucide-react'
import { checkPin, clearPin, isBiometricEnabled } from '../hooks/useAppLock'
import { authenticateWithBiometrics } from '../lib/biometrics'

const PIN_LENGTH = 6

export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [isChecking, setIsChecking] = useState(false)
  const [showRecovery, setShowRecovery] = useState(false)
  const biometricEnabled = isBiometricEnabled()
  const hasAutoPrompted = useRef(false)

  async function tryBiometrics() {
    setIsChecking(true)
    const success = await authenticateWithBiometrics('Unlock Expenses')
    setIsChecking(false)
    if (success) onUnlock()
  }

  useEffect(() => {
    // Guards React StrictMode's dev-only double-invoke, which would
    // otherwise fire two native prompts back to back on every lock.
    if (!biometricEnabled || hasAutoPrompted.current) return
    hasAutoPrompted.current = true
    tryBiometrics()
    // Runs once, when this screen first mounts — not on every re-render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submit(candidate: string) {
    setIsChecking(true)
    const isCorrect = await checkPin(candidate)
    setIsChecking(false)

    if (isCorrect) {
      onUnlock()
      return
    }

    setError(true)
    setPin('')
    window.setTimeout(() => setError(false), 500)
  }

  function press(digit: string) {
    if (isChecking || pin.length >= PIN_LENGTH) return
    const next = pin + digit
    setPin(next)
    if (next.length === PIN_LENGTH) submit(next)
  }

  function backspace() {
    setPin((current) => current.slice(0, -1))
  }

  function handleRecovery() {
    if (
      window.confirm(
        "Turn off the app lock? This can't recover your PIN — it removes the lock (and fingerprint unlock, if it was on) entirely. Your expenses, budgets and accounts are not affected.",
      )
    ) {
      clearPin()
      onUnlock()
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-8 bg-base px-6">
      <div className="flex flex-col items-center gap-2">
        <LockKeyhole size={28} className="text-accent-ink" />
        <p className="text-sm text-subtle">Enter your PIN</p>
      </div>

      <div className={`flex gap-3 ${error ? 'animate-shake' : ''}`}>
        {Array.from({ length: PIN_LENGTH }, (_, index) => (
          <span
            key={index}
            className={`h-3 w-3 rounded-full border ${
              index < pin.length
                ? error
                  ? 'border-danger bg-danger'
                  : 'border-accent-to bg-accent-to'
                : 'border-line'
            }`}
          />
        ))}
      </div>

      <div className="grid grid-cols-3 gap-4">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => press(digit)}
            className="flex h-16 w-16 items-center justify-center rounded-full text-xl font-medium text-content active:bg-pressed"
          >
            {digit}
          </button>
        ))}
        {biometricEnabled ? (
          <button
            type="button"
            onClick={tryBiometrics}
            disabled={isChecking}
            aria-label="Unlock with fingerprint"
            className="flex h-16 w-16 items-center justify-center rounded-full text-accent-ink active:bg-pressed disabled:opacity-50"
          >
            <Fingerprint size={24} />
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => press('0')}
          className="flex h-16 w-16 items-center justify-center rounded-full text-xl font-medium text-content active:bg-pressed"
        >
          0
        </button>
        <button
          type="button"
          onClick={backspace}
          aria-label="Backspace"
          className="flex h-16 w-16 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <Delete size={20} />
        </button>
      </div>

      {showRecovery ? (
        <button
          type="button"
          onClick={handleRecovery}
          className="min-h-11 px-3 text-xs font-medium text-danger"
        >
          Turn off app lock
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowRecovery(true)}
          className="min-h-11 px-3 text-xs text-faint"
        >
          Forgot PIN?
        </button>
      )}
    </div>
  )
}
