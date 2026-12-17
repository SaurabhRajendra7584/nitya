import { useState } from 'react'
import { X } from 'lucide-react'
import clsx from 'clsx'
import {
  archiveAccount,
  createAccount,
  deleteAccountIfUnused,
  restoreAccount,
  updateAccount,
} from '../../../db/repositories/accounts'
import { showNotice } from '../../../lib/notice'
import { parseAmount, toEditableAmount, toMinor } from '../../../lib/currency'
import { CATEGORY_COLOR_SWATCHES } from '../../../lib/categoryPalette'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import { ACCOUNT_TYPES } from '../lib/accountTypes'
import type { Account, AccountType } from '../../../types'

/** Blank means "not set" (null); a bad value is undefined so the caller can reject it. */
function parseBillingDay(text: string): number | null | undefined {
  const trimmed = text.trim()
  if (!trimmed) return null
  const value = Number(trimmed)
  return Number.isInteger(value) && value >= 1 && value <= 28 ? value : undefined
}

export function AccountFormSheet({
  account,
  onClose,
}: {
  account?: Account
  onClose: () => void
}) {
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'bank')
  const [openingBalance, setOpeningBalance] = useState(
    account ? toEditableAmount(account.openingBalanceMinor) : '',
  )
  const [color, setColor] = useState(account?.color ?? CATEGORY_COLOR_SWATCHES[8])
  const [statementDay, setStatementDay] = useState(account?.statementDay ? String(account.statementDay) : '')
  const [dueDay, setDueDay] = useState(account?.dueDay ? String(account.dueDay) : '')
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  const isEditing = account !== undefined

  async function handleSubmit() {
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Give the account a name.')
      return
    }

    const trimmedBalance = openingBalance.trim()
    if (trimmedBalance && parseAmount(trimmedBalance) === null) {
      setError('Opening balance must be a plain amount, or left blank.')
      return
    }

    const statement = parseBillingDay(statementDay)
    const due = parseBillingDay(dueDay)
    if (type === 'card' && (statement === undefined || due === undefined)) {
      setError('Billing days must be a number from 1 to 28, or left blank.')
      return
    }

    setIsSaving(true)
    try {
      const payload = {
        name: trimmedName,
        type,
        openingBalanceMinor: trimmedBalance ? toMinor(trimmedBalance) : 0,
        color,
        statementDay: type === 'card' ? (statement ?? null) : null,
        dueDay: type === 'card' ? (due ?? null) : null,
      }

      if (account) {
        await updateAccount(account.id, payload)
      } else {
        await createAccount(payload)
      }
      onClose()
    } catch {
      setError('Could not save this account. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleArchive() {
    if (!account) return

    setIsSaving(true)
    try {
      await archiveAccount(account.id, !account.isArchived)
      onClose()
    } catch {
      setError('Could not update this account. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    if (!account) return

    setIsSaving(true)
    try {
      const removed = await deleteAccountIfUnused(account.id)
      onClose()
      if (removed) {
        showNotice({
          message: `Deleted ${removed.account.name}`,
          action: {
            label: 'Undo',
            run: () => {
              restoreAccount(removed).catch(() =>
                showNotice({ message: 'Could not restore that account.', tone: 'warning' }),
              )
            },
          },
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this account.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={isEditing ? 'Edit account' : 'Add account'}
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">
            {isEditing ? 'Edit account' : 'Add account'}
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
            <label className="mb-1.5 block text-xs font-medium text-subtle">Name</label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                if (error) setError(null)
              }}
              placeholder="e.g. HDFC Savings, Cash, UPI"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Type</label>
            <div className="grid grid-cols-4 gap-2">
              {ACCOUNT_TYPES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setType(value)}
                  className={clsx(
                    'flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border text-[11px] font-medium transition-colors',
                    type === value
                      ? 'border-accent-to/60 bg-accent-to/10 text-accent-ink'
                      : 'border-line text-subtle',
                  )}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {type === 'card' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-subtle">
                  Statement day <span className="text-faint">(1-28)</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={statementDay}
                  onChange={(event) => setStatementDay(event.target.value)}
                  placeholder="e.g. 15"
                  className="tabular w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-subtle">
                  Due day <span className="text-faint">(1-28)</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={dueDay}
                  onChange={(event) => setDueDay(event.target.value)}
                  placeholder="e.g. 5"
                  className="tabular w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
                />
              </div>
              <p className="col-span-2 -mt-2 text-xs text-faint">
                Used by Card bills to total each cycle and remind you before the due date.
              </p>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              Balance today <span className="text-faint">(optional)</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={openingBalance}
              onChange={(event) => {
                setOpeningBalance(event.target.value)
                if (error) setError(null)
              }}
              placeholder="0.00"
              className="tabular w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
            <p className="mt-1.5 text-xs text-faint">
              What's in the account right now. Expenses and income tracked here are counted against
              it from this point on.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Colour</label>
            <div className="flex flex-wrap gap-2.5">
              {CATEGORY_COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={swatch}
                  className="h-10 w-10 rounded-full transition-transform active:scale-95"
                  style={{
                    backgroundColor: swatch,
                    boxShadow:
                      color === swatch
                        ? `0 0 0 2px var(--color-surface-hi), 0 0 0 4px ${swatch}`
                        : undefined,
                  }}
                />
              ))}
            </div>
          </div>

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
            {isEditing ? 'Save changes' : 'Add account'}
          </button>

          {isEditing && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleArchive}
                disabled={isSaving}
                className="min-h-11 flex-1 rounded-xl border border-line text-sm font-medium text-muted active:bg-pressed disabled:opacity-60"
              >
                {account.isArchived ? 'Unarchive' : 'Archive'}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isSaving}
                className="min-h-11 flex-1 rounded-xl border border-danger/30 bg-danger/10 text-sm font-medium text-danger transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
