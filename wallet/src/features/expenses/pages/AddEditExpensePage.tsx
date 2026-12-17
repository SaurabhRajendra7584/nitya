import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  listAllExpenses,
  restoreExpense,
  updateExpense,
} from '../../../db/repositories/expenses'
import { createSplitExpense, removeSplitExpense } from '../../../db/repositories/splits'
import { listReceiptsForExpense, saveReceiptChanges } from '../../../db/repositories/receipts'
import { todayKey, monthKeyOf } from '../../../lib/dates'
import { toEditableAmount, toMinor } from '../../../lib/currency'
import { confirmHaptic } from '../../../lib/haptics'
import { showNotice } from '../../../lib/notice'
import { PaymentModePicker } from '../components/PaymentModePicker'
import { ReceiptsField, type ReceiptDraft } from '../components/ReceiptsField'
import { findNoteSuggestion } from '../lib/suggest'
import { parseSplitPeople, splitEqually } from '../lib/split'
import { formatMinor } from '../../../lib/currency'
import { paymentModeLabel } from '../../../lib/paymentModes'
import type { Expense } from '../../../types'
import { checkBudgetAfterSave } from '../../budgets/lib/budgetAlert'
import {
  validateExpenseForm,
  type ExpenseFormErrors,
  type ExpenseFormValues,
} from '../../../lib/validate'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import type { Account, AccountType } from '../../../types'
import { DateField } from '../../../components/ui/DateField'

const ACCOUNT_TYPE_FOR_MODE: Record<string, AccountType> = { cash: 'cash', card: 'card', upi: 'bank' }

/** The account a mode implies (Cash → a Cash account, Card → a Card account, UPI → a Bank account), unless the current one already fits. */
function accountForMode(mode: string | null, accounts: Account[], currentId: number | null): number | null {
  const wanted = mode ? ACCOUNT_TYPE_FOR_MODE[mode] : undefined
  if (!wanted) return null
  const current = accounts.find((account) => account.id === currentId)
  if (current?.type === wanted) return currentId
  return accounts.find((account) => account.type === wanted)?.id ?? null
}

function emptyForm(date: string = todayKey()): ExpenseFormValues {
  return {
    amount: '',
    date,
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
  const [form, setForm] = useState<ExpenseFormValues>(() => {
    const base = emptyForm((location.state as { date?: string } | null)?.date)
    // Nitya opens this page as /expenses/new?note=<task title> to log what a task cost.
    const note = isEditing ? null : new URLSearchParams(location.search).get('note')
    return note ? { ...base, notes: note } : base
  })
  const [errors, setErrors] = useState<ExpenseFormErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [history, setHistory] = useState<Expense[]>([])
  const [dismissedSuggestion, setDismissedSuggestion] = useState<string | null>(null)
  const [receipts, setReceipts] = useState<ReceiptDraft[]>([])
  const [removedReceiptIds, setRemovedReceiptIds] = useState<number[]>([])
  const [splitOn, setSplitOn] = useState(false)
  const [splitPeopleText, setSplitPeopleText] = useState('')
  // Once the user picks an account themselves, choosing a mode must not move it.
  const accountChosenByUser = useRef(isEditing)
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

  // Past expenses power the "same as last time" suggestion, which only makes
  // sense while adding.
  useEffect(() => {
    if (isEditing) return
    let isActive = true
    listAllExpenses().then((rows) => {
      if (isActive) setHistory(rows)
    })
    return () => {
      isActive = false
    }
  }, [isEditing])

  useEffect(() => {
    if (!isEditing) return
    let isActive = true
    listReceiptsForExpense(Number(id)).then((rows) => {
      if (isActive) setReceipts(rows.map((row) => ({ id: row.id, dataUrl: row.dataUrl })))
    })
    return () => {
      isActive = false
    }
  }, [id, isEditing])

  const suggestion = useMemo(
    () => (isEditing ? null : findNoteSuggestion(form.notes, history)),
    [isEditing, form.notes, history],
  )
  const showSuggestion = suggestion !== null && dismissedSuggestion !== suggestion.notes

  function applySuggestion() {
    if (!suggestion) return
    const accountStillExists = accounts?.some((account) => account.id === suggestion.accountId)
    if (accountStillExists) accountChosenByUser.current = true
    setForm((current) => ({
      ...current,
      categoryId: suggestion.categoryId,
      paymentMode: suggestion.paymentMode,
      accountId: accountStillExists ? suggestion.accountId : current.accountId,
      amount: current.amount.trim() ? current.amount : toEditableAmount(suggestion.amountMinor),
    }))
    setErrors((current) => ({ ...current, categoryId: undefined, amount: undefined }))
    setDismissedSuggestion(suggestion.notes)
  }

  const splitPeople = splitOn && !isEditing ? parseSplitPeople(splitPeopleText) : []
  const splitPreview = (() => {
    const total = toMinor(form.amount || '0')
    if (splitPeople.length === 0 || !Number.isFinite(total) || total <= 0) return null
    return { ...splitEqually(total, splitPeople.length), total }
  })()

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

      let savedId: number
      let splitUndo: (() => void) | null = null
      if (isEditing) {
        savedId = Number(id)
        await updateExpense(savedId, payload)
      } else if (splitPreview && splitPeople.length > 0) {
        if (splitPreview.mineMinor <= 0) {
          setSaveError('The amount is too small to split between that many people.')
          return
        }
        const result = await createSplitExpense(
          { ...payload, amountMinor: splitPreview.mineMinor },
          splitPeople.map((name) => ({ name, shareMinor: splitPreview.shareMinor })),
        )
        savedId = result.expenseId
        splitUndo = () => {
          removeSplitExpense(result).catch(() =>
            showNotice({ message: 'Could not undo that split.', tone: 'warning' }),
          )
        }
      } else {
        savedId = await createExpense(payload)
      }
      await saveReceiptChanges(
        savedId,
        removedReceiptIds,
        receipts.filter((receipt) => receipt.id === undefined).map((receipt) => receipt.dataUrl),
      )
      confirmHaptic()
      closeBackTo(payload.date)
      if (splitUndo) {
        showNotice({
          message: `Split with ${splitPeople.join(', ')} · ${splitPeople.length} "owed to you" record${splitPeople.length === 1 ? '' : 's'} added`,
          action: { label: 'Undo', run: splitUndo },
        })
      }
      // Best-effort: a failed check must never look like a failed save.
      checkBudgetAfterSave(payload.date, payload.categoryId)
        .then((warning) => {
          if (warning) {
            showNotice({
              message: warning,
              tone: 'warning',
              action: splitUndo ? { label: 'Undo split', run: splitUndo } : undefined,
            })
          }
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
            <DateField
              value={form.date}
              onChange={(event) => {
                setForm((current) => ({ ...current, date: event.target.value }))
                if (errors.date) setErrors((current) => ({ ...current, date: undefined }))
              }}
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
              onChange={(accountId) => {
                accountChosenByUser.current = true
                setForm((current) => ({ ...current, accountId }))
              }}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Payment mode</label>
            <PaymentModePicker
              value={form.paymentMode}
              onChange={(paymentMode) =>
                setForm((current) => ({
                  ...current,
                  paymentMode,
                  accountId: accountChosenByUser.current
                    ? current.accountId
                    : (accountForMode(paymentMode, accounts ?? [], current.accountId) ?? current.accountId),
                }))
              }
            />
          </div>

          {!isEditing && (
            <div className="space-y-2">
              <label className="flex min-h-11 items-center gap-2 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={splitOn}
                  onChange={(event) => setSplitOn(event.target.checked)}
                  className="h-4 w-4 rounded border-line accent-current"
                />
                Split with others
              </label>

              {splitOn && (
                <>
                  <input
                    type="text"
                    value={splitPeopleText}
                    onChange={(event) => setSplitPeopleText(event.target.value)}
                    placeholder="Names, comma separated — e.g. Rahul, Amit"
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
                  />
                  <p className="text-xs text-faint">
                    {splitPreview
                      ? `Split equally: your share ${formatMinor(splitPreview.mineMinor)}, ${splitPeople
                          .map((name) => `${name} ${formatMinor(splitPreview.shareMinor)}`)
                          .join(', ')}. Their shares are saved as money owed to you.`
                      : 'Enter the full bill above and who shared it. Only your share counts as spending.'}
                  </p>
                </>
              )}
            </div>
          )}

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
            {showSuggestion && suggestion && (
              <button
                type="button"
                onClick={applySuggestion}
                className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-accent-to/40 bg-accent-to/10 px-3 text-left text-xs text-accent-ink active:bg-pressed"
              >
                <span className="min-w-0 truncate">
                  Same as last "{suggestion.notes}": {categories?.find((category) => category.id === suggestion.categoryId)?.name ?? 'Category'}
                  {suggestion.paymentMode ? ` · ${paymentModeLabel(suggestion.paymentMode)}` : ''} · {formatMinor(suggestion.amountMinor)}
                </span>
                <span className="shrink-0 font-semibold">Apply</span>
              </button>
            )}
          </div>

          <ReceiptsField
            receipts={receipts}
            onAdd={(dataUrl) => setReceipts((current) => [...current, { dataUrl }])}
            onRemove={(index) => {
              const target = receipts[index]
              if (target?.id !== undefined) setRemovedReceiptIds((current) => [...current, target.id!])
              setReceipts((current) => current.filter((_, position) => position !== index))
            }}
          />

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
