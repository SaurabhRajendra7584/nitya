import { useState } from 'react'
import { X } from 'lucide-react'
import {
  createPassiveIncomeEntry,
  deletePassiveIncomeEntry,
  updatePassiveIncomeEntry,
} from '../../../db/repositories/passiveIncome'
import { parseAmount, toEditableAmount, toMinor } from '../../../lib/currency'
import { todayKey } from '../../../lib/dates'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import { AccountPicker } from '../../accounts/components/AccountPicker'
import { useActiveAccounts, usePreferences } from '../../accounts/hooks/useAccounts'
import type { PassiveIncomeEntry } from '../../../types'

export function PassiveIncomeFormSheet({
  entry,
  onClose,
}: {
  entry?: PassiveIncomeEntry
  onClose: () => void
}) {
  const accounts = useActiveAccounts()
  const preferences = usePreferences()
  const isEditing = entry !== undefined

  const [source, setSource] = useState(entry?.source ?? '')
  const [amount, setAmount] = useState(entry ? toEditableAmount(entry.amountMinor) : '')
  const [date, setDate] = useState(entry?.date ?? todayKey())
  const [notes, setNotes] = useState(entry?.notes ?? '')
  const [accountId, setAccountId] = useState<number | null>(entry?.accountId ?? null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  const resolvedAccountId =
    accountId ??
    accounts?.find((account) => account.id === preferences?.defaultAccountId)?.id ??
    accounts?.[0]?.id ??
    null

  async function handleSubmit() {
    if (!source.trim()) {
      setError('Give this a source, e.g. "Rent" or "Dividends".')
      return
    }

    const amountMinor = parseAmount(amount)
    if (amountMinor === null || amountMinor <= 0) {
      setError('Enter an amount greater than 0.')
      return
    }

    if (!date.trim()) {
      setError('Date is required.')
      return
    }

    setIsSaving(true)
    try {
      const payload = {
        source: source.trim(),
        amountMinor: toMinor(amount),
        date,
        accountId: resolvedAccountId,
        notes,
      }

      if (isEditing) {
        await updatePassiveIncomeEntry(entry.id, payload)
      } else {
        await createPassiveIncomeEntry(payload)
      }
      onClose()
    } catch {
      setError('Could not save this entry. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    if (!isEditing) return
    setIsSaving(true)
    try {
      await deletePassiveIncomeEntry(entry.id)
      onClose()
    } catch {
      setError('Could not delete this entry. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={isEditing ? 'Edit passive income' : 'Add passive income'}
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">
            {isEditing ? 'Edit passive income' : 'Add passive income'}
          </h2>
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
            <label className="mb-1.5 block text-xs font-medium text-subtle">Source</label>
            <input
              type="text"
              value={source}
              onChange={(event) => {
                setSource(event.target.value)
                if (error) setError(null)
              }}
              placeholder="Rent, dividends, freelance, interest…"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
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
            <label className="mb-1.5 block text-xs font-medium text-subtle">Paid into</label>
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
            Save
          </button>

          {isEditing && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isSaving}
              className="w-full rounded-xl border border-danger/30 bg-danger/10 py-3 text-sm font-medium text-danger transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
