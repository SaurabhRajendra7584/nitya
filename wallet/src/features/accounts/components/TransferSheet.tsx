import { useState } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { createTransfer } from '../../../db/repositories/transfers'
import { parseAmount, toMinor } from '../../../lib/currency'
import { todayKey } from '../../../lib/dates'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import { AccountPicker } from './AccountPicker'
import type { Account } from '../../../types'
import { DateField } from '../../../components/ui/DateField'

export interface TransferPreset {
  fromAccountId?: number | null
  toAccountId?: number | null
  amount?: string
  notes?: string
}

export function TransferSheet({
  accounts,
  onClose,
  preset,
}: {
  accounts: Account[]
  onClose: () => void
  preset?: TransferPreset
}) {
  const [fromAccountId, setFromAccountId] = useState<number | null>(
    preset?.fromAccountId !== undefined ? preset.fromAccountId : (accounts[0]?.id ?? null),
  )
  const [toAccountId, setToAccountId] = useState<number | null>(
    preset?.toAccountId !== undefined ? preset.toAccountId : (accounts[1]?.id ?? null),
  )
  const [amount, setAmount] = useState(preset?.amount ?? '')
  const [date, setDate] = useState(todayKey())
  const [notes, setNotes] = useState(preset?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  async function handleSubmit() {
    const parsed = parseAmount(amount)
    if (parsed === null || parsed <= 0) {
      setError('Enter an amount greater than 0.')
      return
    }
    if (fromAccountId === null || toAccountId === null) {
      setError('Pick both accounts.')
      return
    }
    if (fromAccountId === toAccountId) {
      setError('Pick two different accounts.')
      return
    }

    setIsSaving(true)
    try {
      await createTransfer({
        fromAccountId,
        toAccountId,
        amountMinor: toMinor(amount),
        date,
        notes: notes.trim(),
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this transfer.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label="Move money between accounts"
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">Move money</h2>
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
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">From</label>
            <AccountPicker accounts={accounts} value={fromAccountId} onChange={setFromAccountId} />
          </div>

          <div className="flex justify-center text-faint">
            <ArrowRight size={18} className="rotate-90" />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">To</label>
            <AccountPicker accounts={accounts} value={toAccountId} onChange={setToAccountId} />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Date</label>
            <DateField
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              Note <span className="text-faint">(optional)</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="e.g. ATM withdrawal"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          <p className="text-xs text-faint">
            A transfer moves money between your own accounts. It changes both balances and never
            counts as spending.
          </p>

          {error && (
            <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="min-h-11 w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            Save transfer
          </button>
        </div>
      </div>
    </div>
  )
}
