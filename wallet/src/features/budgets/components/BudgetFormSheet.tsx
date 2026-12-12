import { useState } from 'react'
import { X } from 'lucide-react'
import { parseAmount, toEditableAmount, toMinor } from '../../../lib/currency'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'

export function BudgetFormSheet({
  title,
  currentAmountMinor,
  onSave,
  onClear,
  onClose,
}: {
  title: string
  currentAmountMinor: number | null
  onSave: (amountMinor: number) => Promise<void>
  onClear: () => Promise<void>
  onClose: () => void
}) {
  const [amount, setAmount] = useState(
    currentAmountMinor !== null ? toEditableAmount(currentAmountMinor) : '',
  )
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  const isEditing = currentAmountMinor !== null

  async function handleSubmit() {
    const trimmed = amount.trim()
    const parsed = parseAmount(trimmed)
    if (parsed === null || parsed <= 0) {
      setError('Enter a valid amount.')
      return
    }

    setIsSaving(true)
    try {
      await onSave(toMinor(trimmed))
      onClose()
    } catch {
      setError('Could not save budget. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleClear() {
    setIsSaving(true)
    try {
      await onClear()
      onClose()
    } catch {
      setError('Could not clear budget. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={title}
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-5">
          <div>
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value)
                if (error) setError(null)
              }}
              placeholder="0.00"
              className="tabular w-full rounded-xl border border-line bg-surface px-3 py-4 text-3xl font-semibold text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
            {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            Save
          </button>

          {isEditing && (
            <button
              type="button"
              onClick={handleClear}
              disabled={isSaving}
              className="w-full rounded-xl border border-danger/30 bg-danger/10 py-3 text-sm font-medium text-danger transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              Clear budget
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
