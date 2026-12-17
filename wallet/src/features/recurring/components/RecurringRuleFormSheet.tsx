import { useState } from 'react'
import { X } from 'lucide-react'
import clsx from 'clsx'
import { CategoryPicker } from '../../categories/components/CategoryPicker'
import { useCategories } from '../../categories/hooks/useCategories'
import { AccountPicker } from '../../accounts/components/AccountPicker'
import { PaymentModePicker } from '../../expenses/components/PaymentModePicker'
import { useActiveAccounts, usePreferences } from '../../accounts/hooks/useAccounts'
import {
  createRecurringRule,
  deleteRecurringRule,
  restoreRecurringRule,
  updateRecurringRule,
} from '../../../db/repositories/recurring'
import { showNotice } from '../../../lib/notice'
import { toEditableAmount, toMinor } from '../../../lib/currency'
import { todayKey } from '../../../lib/dates'
import { deriveAnchors } from '../../../lib/recurrence'
import {
  validateRecurringForm,
  type RecurringFormErrors,
  type RecurringFormValues,
} from '../../../lib/validate'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import type { RecurringFrequency, RecurringRule } from '../../../types'
import { DateField } from '../../../components/ui/DateField'

const FREQUENCIES: Array<{ value: RecurringFrequency; label: string }> = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'weekly', label: 'Weekly' },
]

function initialForm(rule: RecurringRule | undefined): RecurringFormValues {
  if (!rule) {
    return {
      label: '',
      amount: '',
      categoryId: null,
      paymentMode: null,
      frequency: 'monthly',
      interval: '1',
      startDate: todayKey(),
      endDate: '',
      tags: '',
      notes: '',
    }
  }

  return {
    label: rule.label,
    amount: toEditableAmount(rule.templateAmountMinor),
    categoryId: rule.templateCategoryId,
    paymentMode: rule.templatePaymentMode ?? null,
    frequency: rule.frequency,
    interval: String(rule.interval),
    startDate: rule.startDate,
    endDate: rule.endDate ?? '',
    tags: rule.templateTags.join(', '),
    notes: rule.templateNotes,
  }
}

export function RecurringRuleFormSheet({
  rule,
  onClose,
}: {
  rule?: RecurringRule
  onClose: () => void
}) {
  const categories = useCategories()
  const accounts = useActiveAccounts()
  const preferences = usePreferences()
  const [accountId, setAccountId] = useState<number | null>(rule?.templateAccountId ?? null)
  const [form, setForm] = useState<RecurringFormValues>(() => initialForm(rule))
  const [errors, setErrors] = useState<RecurringFormErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  const isEditing = rule !== undefined

  const resolvedAccountId =
    accountId ??
    accounts?.find((account) => account.id === preferences?.defaultAccountId)?.id ??
    accounts?.[0]?.id ??
    null

  function update<K extends keyof RecurringFormValues>(key: K, value: RecurringFormValues[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    if (errors[key as keyof RecurringFormErrors]) {
      setErrors((current) => ({ ...current, [key]: undefined }))
    }
  }

  async function handleSubmit() {
    const validationErrors = validateRecurringForm(form)
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length > 0) return

    setIsSaving(true)
    try {
      const payload = {
        label: form.label.trim(),
        templateCategoryId: form.categoryId!,
        templateAccountId: resolvedAccountId,
        templatePaymentMode: form.paymentMode,
        templateAmountMinor: toMinor(form.amount),
        templateNotes: form.notes,
        templateTags: form.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        frequency: form.frequency,
        interval: Number(form.interval),
        ...deriveAnchors(form.startDate, form.frequency),
        startDate: form.startDate,
        endDate: form.endDate.trim() ? form.endDate : null,
      }

      if (rule) {
        // A changed start date re-anchors the schedule; otherwise the rule
        // keeps its place in the cycle and the new schedule applies from
        // there, so editing an amount never retroactively shifts run dates.
        const nextRunDate = form.startDate === rule.startDate ? rule.nextRunDate : form.startDate
        await updateRecurringRule(rule.id, { ...payload, nextRunDate })
      } else {
        await createRecurringRule({
          ...payload,
          // Starting in the past is meaningful: the next app open catches up
          // every period missed since then.
          nextRunDate: form.startDate,
          lastRunDate: null,
          isActive: true,
        })
      }

      onClose()
    } catch {
      setSaveError('Could not save this recurring expense. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    if (!rule) return

    setIsSaving(true)
    try {
      const removed = await deleteRecurringRule(rule.id)
      onClose()
      if (removed) {
        showNotice({
          // Says what survives, since the confirm dialog that used to explain it is gone.
          message: `Deleted ${removed.rule.label} · logged expenses kept`,
          action: {
            label: 'Undo',
            run: () => {
              restoreRecurringRule(removed).catch(() =>
                showNotice({ message: 'Could not restore that recurring expense.', tone: 'warning' }),
              )
            },
          },
        })
      }
    } catch {
      setSaveError('Could not delete this recurring expense. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const unit = form.frequency === 'monthly' ? 'month' : 'week'
  const intervalCount = Number(form.interval)

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={isEditing ? 'Edit recurring expense' : 'Add recurring expense'}
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">
            {isEditing ? 'Edit recurring' : 'Add recurring'}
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
              value={form.amount}
              onChange={(event) => update('amount', event.target.value)}
              placeholder="0.00"
              className="tabular w-full rounded-xl border border-line bg-surface px-3 py-4 text-3xl font-semibold text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
            {errors.amount && <p className="mt-1.5 text-xs text-danger">{errors.amount}</p>}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Name</label>
            <input
              type="text"
              value={form.label}
              onChange={(event) => update('label', event.target.value)}
              placeholder="e.g. Rent, Netflix, Gym"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
            {errors.label && <p className="mt-1.5 text-xs text-danger">{errors.label}</p>}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Category</label>
            <CategoryPicker
              categories={categories ?? []}
              value={form.categoryId}
              onChange={(categoryId) => update('categoryId', categoryId)}
            />
            {errors.categoryId && (
              <p className="mt-1.5 text-xs text-danger">{errors.categoryId}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Paid from</label>
            <AccountPicker
              accounts={accounts ?? []}
              value={resolvedAccountId}
              onChange={setAccountId}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Payment mode</label>
            <PaymentModePicker
              value={form.paymentMode}
              onChange={(paymentMode) => update('paymentMode', paymentMode)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Repeats</label>
            <div className="flex gap-2">
              {FREQUENCIES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => update('frequency', option.value)}
                  className={clsx(
                    'min-h-11 flex-1 rounded-xl border text-sm font-medium transition-colors',
                    form.frequency === option.value
                      ? 'border-accent-to/60 bg-accent-to/10 text-accent-ink'
                      : 'border-line text-subtle',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              Every how many {unit}s?
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={form.interval}
              onChange={(event) => update('interval', event.target.value)}
              className="tabular w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content focus:border-accent-to/50 focus:outline-none"
            />
            {errors.interval ? (
              <p className="mt-1.5 text-xs text-danger">{errors.interval}</p>
            ) : (
              <p className="mt-1.5 text-xs text-faint">
                {intervalCount === 1 ? `Every ${unit}` : `Every ${intervalCount} ${unit}s`}, on the
                same day as the start date.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">Starts</label>
              <DateField
                value={form.startDate}
                onChange={(event) => update('startDate', event.target.value)}
              />
              {errors.startDate && (
                <p className="mt-1.5 text-xs text-danger">{errors.startDate}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">
                Ends <span className="text-faint">(optional)</span>
              </label>
              <DateField
 clearable
                value={form.endDate}
                onChange={(event) => update('endDate', event.target.value)}
              />
              {errors.endDate && <p className="mt-1.5 text-xs text-danger">{errors.endDate}</p>}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Tags</label>
            <input
              type="text"
              value={form.tags}
              onChange={(event) => update('tags', event.target.value)}
              placeholder="tags, comma separated"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(event) => update('notes', event.target.value)}
              placeholder="Added to every logged expense"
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
            className="min-h-11 w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {isEditing ? 'Save changes' : 'Add recurring expense'}
          </button>

          {isEditing && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isSaving}
              className="min-h-11 w-full rounded-xl border border-danger/30 bg-danger/10 py-3 text-sm font-medium text-danger transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
