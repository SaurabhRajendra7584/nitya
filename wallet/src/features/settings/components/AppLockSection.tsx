import { useEffect, useState } from 'react'
import { Delete, Fingerprint, LockKeyhole, ShieldCheck } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import {
  isLockEnabled,
  setPin,
  clearPin,
  checkPin,
  isBiometricEnabled,
  setBiometricEnabled,
} from '../../../hooks/useAppLock'
import { authenticateWithBiometrics, isBiometricAvailable } from '../../../lib/biometrics'

const PIN_LENGTH = 6

function PinEntrySheet({
  title,
  subtitle,
  onSubmit,
  onClose,
}: {
  title: string
  subtitle: string
  onSubmit: (pin: string) => void
  onClose: () => void
}) {
  const [pin, setPinValue] = useState('')
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  function press(digit: string) {
    if (pin.length >= PIN_LENGTH) return
    const next = pin + digit
    setPinValue(next)
    if (next.length === PIN_LENGTH) onSubmit(next)
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={title}
        className="flex flex-col items-center gap-6 rounded-t-3xl border-t border-line bg-surface-hi px-4 pt-8 pb-10 focus:outline-none"
      >
        <div className="text-center">
          <h2 className="text-lg font-medium tracking-tight">{title}</h2>
          <p className="mt-1 text-xs text-subtle">{subtitle}</p>
        </div>

        <div className="flex gap-3">
          {Array.from({ length: PIN_LENGTH }, (_, index) => (
            <span
              key={index}
              className={`h-3 w-3 rounded-full border ${index < pin.length ? 'border-accent-to bg-accent-to' : 'border-line'}`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-4">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => press(digit)}
              className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-medium text-content active:bg-pressed"
            >
              {digit}
            </button>
          ))}
          <span />
          <button
            type="button"
            onClick={() => press('0')}
            className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-medium text-content active:bg-pressed"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPinValue((current) => current.slice(0, -1))}
            aria-label="Backspace"
            className="flex h-14 w-14 items-center justify-center rounded-full text-subtle active:bg-pressed"
          >
            <Delete size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}

type Step = 'idle' | 'verify' | 'create' | 'confirm'
type PendingAction = 'change' | 'disable'

export function AppLockSection() {
  const [isEnabled, setIsEnabled] = useState(isLockEnabled)
  const [step, setStep] = useState<Step>('idle')
  const [pendingAction, setPendingAction] = useState<PendingAction>('change')
  const [firstEntry, setFirstEntry] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [biometricAvailable, setBiometricAvailable] = useState(false)
  const [biometricEnabled, setBiometricEnabledState] = useState(isBiometricEnabled)
  const [isBiometricBusy, setIsBiometricBusy] = useState(false)

  useEffect(() => {
    isBiometricAvailable().then(setBiometricAvailable)
  }, [])

  async function handleToggleBiometric() {
    setError(null)

    if (biometricEnabled) {
      setBiometricEnabled(false)
      setBiometricEnabledState(false)
      return
    }

    // Proves it actually works on this device before flipping the switch —
    // otherwise "on" could mean "always falls through to the PIN anyway" with
    // no way for the user to tell the difference until the next lock.
    setIsBiometricBusy(true)
    const confirmed = await authenticateWithBiometrics('Confirm to turn on fingerprint unlock')
    setIsBiometricBusy(false)

    if (!confirmed) {
      setError('Could not confirm — fingerprint unlock was not turned on.')
      return
    }

    setBiometricEnabled(true)
    setBiometricEnabledState(true)
  }

  function handleStartSetup() {
    setError(null)
    // Changing an existing PIN requires proving the current one first, so an
    // unattended-but-unlocked phone can't be used to lock the real owner out.
    setPendingAction('change')
    setStep(isEnabled ? 'verify' : 'create')
  }

  function handleStartDisable() {
    setError(null)
    setPendingAction('disable')
    setStep('verify')
  }

  async function handleVerifyEntered(pin: string) {
    if (!(await checkPin(pin))) {
      setError('That PIN was incorrect.')
      setStep('idle')
      return
    }

    if (pendingAction === 'disable') {
      clearPin()
      setIsEnabled(false)
      setBiometricEnabledState(false)
      setStep('idle')
      return
    }

    setStep('create')
  }

  async function handleCreateEntered(pin: string) {
    setFirstEntry(pin)
    setStep('confirm')
  }

  async function handleConfirmEntered(pin: string) {
    if (pin !== firstEntry) {
      setError("PINs didn't match — try again.")
      setStep('idle')
      setFirstEntry('')
      return
    }

    await setPin(pin)
    setIsEnabled(true)
    setStep('idle')
    setFirstEntry('')
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <LockKeyhole size={18} className="text-accent-ink" />
        <h2 className="text-sm font-medium">App lock</h2>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      {isEnabled ? (
        <>
          <p className="flex items-center gap-1.5 text-xs text-safe">
            <ShieldCheck size={13} />A PIN is required every time the app is opened.
          </p>

          {biometricAvailable && (
            <div className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Fingerprint size={16} className="text-accent-ink" />
                <div>
                  <p className="text-sm">Unlock with fingerprint</p>
                  <p className="text-xs text-faint">Faster than typing the PIN — it's still there as backup</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={biometricEnabled}
                aria-label="Unlock with fingerprint"
                disabled={isBiometricBusy}
                onClick={handleToggleBiometric}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                  biometricEnabled ? 'bg-accent-to' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                    biometricEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleStartSetup}
              className="min-h-11 flex-1 rounded-xl border border-line text-sm font-medium text-muted active:bg-pressed"
            >
              Change PIN
            </button>
            <button
              type="button"
              onClick={handleStartDisable}
              className="min-h-11 flex-1 rounded-xl border border-danger/30 bg-danger/10 text-sm font-medium text-danger active:bg-danger/20"
            >
              Turn off
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-subtle">
            Require a 6-digit PIN before this app opens. It protects the screen, not the data
            underneath — pair it with your phone's own lock screen for real security, since anyone
            who forgets their PIN can only remove the lock, not recover it.
          </p>
          <button
            type="button"
            onClick={handleStartSetup}
            className="min-h-11 w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
          >
            Set a PIN
          </button>
        </>
      )}

      {step === 'verify' && (
        <PinEntrySheet
          title="Enter your current PIN"
          subtitle={
            pendingAction === 'disable'
              ? 'Confirms it’s really you before turning the lock off'
              : 'Confirms it’s really you before changing it'
          }
          onSubmit={handleVerifyEntered}
          onClose={() => setStep('idle')}
        />
      )}

      {step === 'create' && (
        <PinEntrySheet
          title="Choose a PIN"
          subtitle="6 digits — you'll enter it every time you open the app"
          onSubmit={handleCreateEntered}
          onClose={() => setStep('idle')}
        />
      )}

      {step === 'confirm' && (
        <PinEntrySheet
          title="Confirm your PIN"
          subtitle="Enter the same 6 digits again"
          onSubmit={handleConfirmEntered}
          onClose={() => {
            setStep('idle')
            setFirstEntry('')
          }}
        />
      )}
    </Card>
  )
}
