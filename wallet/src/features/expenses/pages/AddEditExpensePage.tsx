import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams, type Location } from 'react-router-dom'
import { Copy, X } from 'lucide-react'
import { CategoryPicker } from '../../categories/components/CategoryPicker'
import { useCategories } from '../../categories/hooks/useCategories'
import { AccountPicker } from '../../accounts/components/AccountPicker'
import { useActiveAccounts, usePreferences } from '../../accounts/hooks/useAccounts'
import {
  createExpense,
  deleteExpense,
  getExpense,
  restoreExpense,
  updateExpense,
} from '../../../db/repositories/expenses'
import { todayKey, monthKeyOf } from '../../../lib/dates'
import { toEditableAmount, toMinor } from '../../../lib/currency'
import { confirmHaptic } from '../../../lib/haptics'
import { showNotice } from '../../../lib/notice'
import { PAYMENT_MODES } from '../../../lib/paymentModes'
import { checkBudgetAfterSave } from '../../budgets/lib/budgetAlert'
import {
  validateExpenseForm,
  type ExpenseFormErrors,
  type ExpenseFormValues,
} from '../../../lib/validate'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'

function emptyForm(): ExpenseFormValues {
  return {
    amount: '',
    date: todayKey(),
    categoryId: null,
    accountId: null,
    paymentMode: null,
    tags: '',
    notes: '',
  }
}

export function AddEditExpensePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { id } = useParams<{ id: string }>()
  const isEditing = id !== undefined

  // The month switchers persist as a `?month=` URL param on the background
  // location behind this sheet. If the user browsed to a past/future month
  // before adding or editing an expense, a plain navigate(-1) would drop them
  // back on that same stale month — the saved expense would be correctly
  // stored but invisible on a screen silently showing a different month.
  // Instead, jump the background's month to match the date just saved.
  function closeBackTo(savedDate: string) {
    const backgroundLocation = (location.state as { backgroundLocation?: Location } | null)
      ?.backgroundLocation
    const monthAwarePaths = ['/', '/expenses', '/budgets']

    if (backgroundLocation && monthAwarePaths.includes(backgroundLocation.pathname)) {
      const params = new URLSearchParams(backgroundLocation.search)
      params.set('month', monthKeyOf(savedDate))
      navigate(`${backgroundLocation.pathname}?${params.toString()}`, { replace: true })
    } else {
      navigate(-1)
    }
  }

  const categories = useCategories()
  const accounts = useActiveAccounts()
  const preferences = usePreferences()
  const [form, setForm] = useState<ExpenseFormValues>(emptyForm)
  const [errors, setErrors] = useState<ExpenseFormErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const closeSheet = useCallback(() => navigate(-1), [navigate])
  const { backdropProps, dialogProps } = useSheetDismiss(closeSheet)

  useEffect(() => {
    if (!isEditing) return

    let isActive = true
    getExpense(Number(id)).then((expense) => {
      if (!isActive || !expense) return
      setForm({
        amount: toEditableAmount(expense.amountMinor),
        date: expense.date,
        categoryId: expense.categoryId,
        accountId: expense.accountId,
        paymentMode: expense.paymentMode ?? null,
        tags: expense.tags.join(', '),
        notes: expense.notes,
      })
    })

    return () => {
      isActive = false
    }
  }, [id, isEditing])

  // A new expense starts on the preferred account so the common case is a
  // straight save; editing keeps whatever the row already had.
  useEffect(() => {
    if (isEditing || !preferences || !accounts) return

    setForm((current) => {
      if (current.accountId !== null) return current

      const fallback =
        accounts.find((account) => account.id === preferences.defaultAccountId) ?? accounts[0]

      return fallback ? { ...current, accountId: fallback.id } : current
    })
  }, [isEditing, preferences, accounts])

  async function handleSubmit() {
    const validationErrors = validateExpenseForm(form)
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length > 0) return

    setIsSaving(true)
    try {
      const payload = {
        amountMinor: toMinor(form.amount),
        date: form.date,
        categoryId: form.categoryId!,
        accountId: form.accountId,
        paymentMode: form.paymentMode,
        tags: form.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        notes: form.notes,
        recurringRuleId: null,
        isRecurringInstance: false,
      }

      if (isEditing) {
        await updateExpense(Number(id), payload)
      } else {
        await createExpense(payload)
      }
      confirmHaptic()
      closeBackTo(payload.date)
      // Best-effort: a failed check must never look like a failed save.
      checkBudgetAfterSave(payload.date, payload.categoryId)
        .then((warning) => {
          if (warning) showNotice({ message: warning, tone: 'warning' })
        })
        .catch(() => {})
    } catch {
      setSaveError('Could not save this expense. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    if (!isEditing) return

    setIsSaving(true)
    try {
      const removed = await deleteExpense(Number(id))
      navigate(-1)
      if (removed) {
        showNotice({
          message: 'Expense deleted',
          action: {
            label: 'Undo',
            run: () => {
              restoreExpense(removed).catch(() =>
                showNotice({ message: 'Could not restore that expense.', tone: 'warning' }),
              )
            },
          },
        })
      }
    } catch {
      setSaveError('Could not delete this expense. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  // Repeats this expense dated today as a new, independent row, then swaps
  // straight into editing the copy — for the common case of "this again, but
  // the amount's slightly different today" without re-filling the whole form.
  // The original is never touched.
  async function handleDuplicate() {
    setIsSaving(true)
    try {
      const newId = await createExpense({
        amountMinor: toMinor(form.amount),
        date: todayKey(),
        categoryId: form.categoryId!,
        accountId: form.accountId,
        paymentMode: form.paymentMode,
        tags: form.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        notes: form.notes,
        recurringRuleId: null,
        isRecurringInstance: false,
      })
      navigate(`/expenses/${newId}/edit`, { replace: true, state: location.state })
    } catch {
      setSaveError('Could not duplicate this expense. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={isEditing ? 'Edit expense' : 'Add expense'}
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">
            {isEditing ? 'Edit expense' : 'Add expense'}
          </h2>
          <button
            onClick={closeSheet}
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
              value={form.amount}
              onChange={(event) => {
                setForm((current) => ({ ...current, amount: event.target.value }))
                if (errors.amount) setErrors((current) => ({ ...current, amount: undefined }))
              }}
              placeholder="0.00"
              className="tabular w-full rounded-xl border border-line bg-surface px-3 py-4 text-3xl font-semibold text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
            {errors.amount && <p className="mt-1.5 text-xs text-danger">{errors.amount}</p>}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Date</label>
            <input
              type="date"
              value={form.date}
              onChange={(event) => {
                setForm((current) => ({ ...current, date: event.target.value }))
                if (errors.date) setErrors((current) => ({ ...current, date: undefined }))
              }}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content focus:border-accent-to/50 focus:outline-none"
            />
            {errors.date && <p className="mt-1.5 text-xs text-danger">{errors.date}</p>}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Category</label>
            <CategoryPicker
              categories={categories ?? []}
              value={form.categoryId}
              onChange={(categoryId) => {
                setForm((current) => ({ ...current, categoryId }))
                if (errors.categoryId)
                  setErrors((current) => ({ ...current, categoryId: undefined }))
              }}
            />
            {errors.categoryId && (
              <p className="mt-1.5 text-xs text-danger">{errors.categoryId}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Paid from</label>
            <AccountPicker
              accounts={accounts ?? []}
              value={form.accountId}
              onChange={(accountId) => setForm((current) => ({ ...current, accountId }))}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Payment mode</label>
            <div className="grid grid-cols-4 gap-1.5">
              {PAYMENT_MODES.map(({ value, label }) => {
                const active = form.paymentMode === value
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        paymentMode: active ? null : value,
                      }))
                    }
                    className={`rounded-xl border py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'border-accent-to/60 bg-accent-from/10 text-accent-to'
                        : 'border-line bg-surface text-muted active:bg-pressed'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Tags</label>
            <input
              type="text"
              value={form.tags}
              onChange={(event) =>
                setForm((current) => ({ ...current, tags: event.target.value }))
              }
              placeholder="tags, comma separated"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Notes</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(event) =>
                setForm((current) => ({ ...current, notes: event.target.value }))
              }
              placeholder="Add a note"
              className="w-full resize-none rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          {saveError && (
            <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
              {saveError}
            </p>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            Save expense
          </button>

          {isEditing && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDuplicate}
                disabled={isSaving || form.categoryId === null}
                className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-medium text-muted active:bg-pressed disabled:opacity-60"
              >
                <Copy size={14} />
                Duplicate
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
