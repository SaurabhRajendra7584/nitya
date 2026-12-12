import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, X } from 'lucide-react'
import { clearIncomeForMonth, setIncomeForMonth } from '../../../db/repositories/income'
import { parseAmount, toEditableAmount, toMinor } from '../../../lib/currency'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import { AccountPicker } from '../../accounts/components/AccountPicker'
import { useActiveAccounts, usePreferences } from '../../accounts/hooks/useAccounts'

export function IncomeSheet({
  monthKey,
  currentAmountMinor,
  currentAccountId,
  onClose,
}: {
  monthKey: string
  currentAmountMinor: number | null
  currentAccountId?: number | null
  onClose: () => void
}) {
  const accounts = useActiveAccounts()
  const preferences = usePreferences()
  const [amount, setAmount] = useState(
    currentAmountMinor !== null ? toEditableAmount(currentAmountMinor) : '',
  )
  const [accountId, setAccountId] = useState<number | null>(currentAccountId ?? null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  // Fall back to the preferred account once accounts have loaded.
  const resolvedAccountId =
    accountId ??
    accounts?.find((account) => account.id === preferences?.defaultAccountId)?.id ??
    accounts?.[0]?.id ??
    null

  const isEditing = currentAmountMinor !== null

  async function handleSubmit() {
    const mainTrimmed = amount.trim()

    if (!mainTrimmed) {
      await clearIncomeForMonth(monthKey)
      onClose()
      return
    }

    const mainMinor = parseAmount(mainTrimmed)
    if (mainMinor === null || mainMinor < 0) {
      setError('Enter a valid main income amount.')
      return
    }

    setIsSaving(true)
    try {
      await setIncomeForMonth(monthKey, toMinor(mainTrimmed), resolvedAccountId)
      onClose()
    } catch {
      setError('Could not save income. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleClear() {
    setIsSaving(true)
    try {
      await clearIncomeForMonth(monthKey)
      onClose()
    } catch {
      setError('Could not clear income. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={isEditing ? 'Edit monthly income' : 'Set monthly income'}
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">
            {isEditing ? 'Edit monthly income' : 'Set monthly income'}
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
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              Main income <span className="text-faint">(salary)</span>
            </label>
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

          <Link
            to={`/passive-income?month=${monthKey}`}
            onClick={onClose}
            className="flex min-h-11 items-center justify-between rounded-xl border border-line-soft bg-elevated px-3 py-2.5"
          >
            <span className="text-xs font-medium text-subtle">
              Side income <span className="text-faint">(rent, dividends, freelance…)</span>
            </span>
            <span className="flex items-center gap-1 text-xs font-medium text-accent-ink">
              Manage
              <ArrowUpRight size={14} />
            </span>
          </Link>

          {error && <p className="text-xs text-danger">{error}</p>}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Paid into</label>
            <AccountPicker
              accounts={accounts ?? []}
              value={resolvedAccountId}
              onChange={setAccountId}
            />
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
              Clear income
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
