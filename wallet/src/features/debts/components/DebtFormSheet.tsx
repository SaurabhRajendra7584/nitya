import { useState } from 'react'
import clsx from 'clsx'
import { X } from 'lucide-react'
import { createDebt, deleteDebt, restoreDebt, updateDebt } from '../../../db/repositories/debts'
import { showNotice } from '../../../lib/notice'
import { parseAmount, toEditableAmount, toMinor } from '../../../lib/currency'
import { todayKey } from '../../../lib/dates'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import { AccountPicker } from '../../accounts/components/AccountPicker'
import { useActiveAccounts, usePreferences } from '../../accounts/hooks/useAccounts'
import type { Debt, DebtType } from '../../../types'

export function DebtFormSheet({
  debt,
  defaultType,
  onClose,
}: {
  debt?: Debt
  defaultType: DebtType
  onClose: () => void
}) {
  const accounts = useActiveAccounts()
  const preferences = usePreferences()
  const isEditing = debt !== undefined

  const [type, setType] = useState<DebtType>(debt?.type ?? defaultType)
  const [counterparty, setCounterparty] = useState(debt?.counterparty ?? '')
  const [principal, setPrincipal] = useState(debt ? toEditableAmount(debt.principalMinor) : '')
  const [date, setDate] = useState(debt?.date ?? todayKey())
  const [dueDate, setDueDate] = useState(debt?.dueDate ?? '')
  const [notes, setNotes] = useState(debt?.notes ?? '')
  const [accountId, setAccountId] = useState<number | null>(debt?.accountId ?? null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  const resolvedAccountId =
    accountId ??
    accounts?.find((account) => account.id === preferences?.defaultAccountId)?.id ??
    accounts?.[0]?.id ??
    null

  async function handleSubmit() {
    if (!counterparty.trim()) {
      setError(type === 'lent' ? 'Who did you lend this to?' : 'Who did you borrow this from?')
      return
    }

    const principalMinor = parseAmount(principal)
    if (principalMinor === null || principalMinor <= 0) {
      setError('Enter an amount greater than 0.')
      return
    }

    if (!date.trim()) {
      setError('Date is required.')
      return
    }

    if (dueDate.trim() && dueDate < date) {
      setError('Due date must be on or after the date.')
      return
    }

    setIsSaving(true)
    try {
      const payload = {
        type,
        counterparty: counterparty.trim(),
        principalMinor: toMinor(principal),
        date,
        dueDate: dueDate.trim() || null,
        accountId: resolvedAccountId,
        notes,
      }

      if (isEditing) {
        await updateDebt(debt.id, payload)
      } else {
        await createDebt(payload)
      }
      onClose()
    } catch {
      setError('Could not save this record. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    if (!isEditing) return

    setIsSaving(true)
    try {
      const removed = await deleteDebt(debt.id)
      onClose()
      if (removed) {
        showNotice({
          message: `Deleted ${removed.debt.counterparty || 'record'}`,
          action: {
            label: 'Undo',
            run: () => {
              restoreDebt(removed).catch(() =>
                showNotice({ message: 'Could not restore that record.', tone: 'warning' }),
              )
            },
          },
        })
      }
    } catch {
      setError('Could not delete this record. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={isEditing ? 'Edit debt record' : 'Add debt record'}
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">
            {isEditing ? 'Edit record' : 'Add record'}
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
          <div className="flex rounded-xl border border-line p-1">
            <button
              type="button"
              onClick={() => setType('lent')}
              className={clsx(
                'flex-1 rounded-lg py-2 text-sm font-medium transition-colors',
                type === 'lent' ? 'bg-safe/15 text-safe' : 'text-faint',
              )}
            >
              I lent money
            </button>
            <button
              type="button"
              onClick={() => setType('borrowed')}
              className={clsx(
                'flex-1 rounded-lg py-2 text-sm font-medium transition-colors',
                type === 'borrowed' ? 'bg-danger/15 text-danger' : 'text-faint',
              )}
            >
              I borrowed money
            </button>
          </div>

          <div>
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={principal}
              onChange={(event) => {
                setPrincipal(event.target.value)
                if (error) setError(null)
              }}
              placeholder="0.00"
              className="tabular w-full rounded-xl border border-line bg-surface px-3 py-4 text-3xl font-semibold text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              {type === 'lent' ? 'Lent to' : 'Borrowed from'}
            </label>
            <input
              type="text"
              value={counterparty}
              onChange={(event) => {
                setCounterparty(event.target.value)
                if (error) setError(null)
              }}
              placeholder="Name"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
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
                Due date <span className="text-faint">(optional)</span>
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content focus:border-accent-to/50 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              {type === 'lent' ? 'Paid from' : 'Received into'}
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
