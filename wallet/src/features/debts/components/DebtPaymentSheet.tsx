import { useState } from 'react'
import { X } from 'lucide-react'
import { addDebtPayment } from '../../../db/repositories/debts'
import { formatMinor, parseAmount, toMinor } from '../../../lib/currency'
import { todayKey } from '../../../lib/dates'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import { AccountPicker } from '../../accounts/components/AccountPicker'
import { useActiveAccounts, usePreferences } from '../../accounts/hooks/useAccounts'
import type { DebtWithOutstanding } from '../lib/debtStats'

export function DebtPaymentSheet({
  debt,
  onClose,
}: {
  debt: DebtWithOutstanding
  onClose: () => void
}) {
  const accounts = useActiveAccounts()
  const preferences = usePreferences()
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayKey())
  const [notes, setNotes] = useState('')
  const [accountId, setAccountId] = useState<number | null>(debt.accountId)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  const resolvedAccountId =
    accountId ??
    accounts?.find((account) => account.id === preferences?.defaultAccountId)?.id ??
    accounts?.[0]?.id ??
    null

  async function handleSubmit() {
    const amountMinor = parseAmount(amount)
    if (amountMinor === null || amountMinor <= 0) {
      setError('Enter an amount greater than 0.')
      return
    }

    setIsSaving(true)
    try {
      await addDebtPayment({
        debtId: debt.id,
        amountMinor: toMinor(amount),
        date,
        accountId: resolvedAccountId,
        notes,
      })
      onClose()
    } catch {
      setError('Could not save this repayment. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label="Record repayment"
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">Record repayment</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
          >
            <X size={20} />
          </button>
        </div>

        <p className="mb-4 text-xs text-faint">
          {debt.counterparty} · {formatMinor(debt.outstandingMinor)} outstanding
        </p>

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
            <label className="mb-1.5 block text-xs font-medium text-subtle">Date</label>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              {debt.type === 'lent' ? 'Received into' : 'Paid from'}
            </label>
            <AccountPicker
              accounts={accounts ?? []}
              value={resolvedAccountId}
              onChange={setAccountId}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Add a note"
              className="w-full resize-none rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-danger">{error}</p>}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            Save repayment
          </button>
        </div>
      </div>
    </div>
  )
}
