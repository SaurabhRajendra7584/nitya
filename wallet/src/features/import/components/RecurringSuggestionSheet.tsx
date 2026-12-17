import { useState } from 'react'
import { Check, Repeat, X } from 'lucide-react'
import { createRecurringRule } from '../../../db/repositories/recurring'
import { computeNextRunDate, deriveAnchors } from '../../../lib/recurrence'
import { formatMinor } from '../../../lib/currency'
import { confirmHaptic } from '../../../lib/haptics'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import { useCategories } from '../../categories/hooks/useCategories'
import type { RecurringCandidate } from '../lib/recurringSuggestions'

export function RecurringSuggestionSheet({
  candidates,
  accountId,
  onClose,
}: {
  candidates: RecurringCandidate[]
  accountId: number | null
  onClose: () => void
}) {
  const categories = useCategories()
  const [addedKeys, setAddedKeys] = useState<Set<string>>(new Set())
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  async function handleMakeRecurring(candidate: RecurringCandidate) {
    const key = candidate.notes
    setPendingKey(key)

    try {
      const schedule = { frequency: 'monthly' as const, interval: 1, ...deriveAnchors(candidate.mostRecentDate, 'monthly') }

      await createRecurringRule({
        label: candidate.notes.slice(0, 40) || 'Recurring bill',
        templateCategoryId: candidate.categoryId,
        templateAccountId: accountId,
        templatePaymentMode: candidate.paymentMode,
        templateAmountMinor: candidate.amountMinor,
        templateNotes: candidate.notes,
        templateTags: [],
        frequency: 'monthly',
        interval: 1,
        dayOfMonth: schedule.dayOfMonth,
        weekday: schedule.weekday,
        startDate: candidate.mostRecentDate,
        // The most recent occurrence is already logged as a plain expense —
        // the schedule picks up from the period after it, not that one again.
        nextRunDate: computeNextRunDate(schedule, candidate.mostRecentDate),
        lastRunDate: candidate.mostRecentDate,
        isActive: true,
        endDate: null,
      })
      confirmHaptic()
      setAddedKeys((current) => new Set(current).add(key))
    } finally {
      setPendingKey(null)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label="Recurring bill suggestions"
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">Looks recurring</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
          >
            <X size={20} />
          </button>
        </div>
        <p className="mb-4 text-xs text-faint">
          These showed up in more than one month at about the same amount — turn them into
          recurring bills so they're logged automatically from now on.
        </p>

        <div className="space-y-2">
          {candidates.map((candidate) => {
            const isAdded = addedKeys.has(candidate.notes)
            const isPending = pendingKey === candidate.notes
            const category = categories?.find((item) => item.id === candidate.categoryId)

            return (
              <div
                key={candidate.notes}
                className="flex items-center gap-3 rounded-xl border border-line-soft bg-elevated px-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{candidate.notes}</p>
                  <p className="text-xs text-faint">
                    {category?.name ?? 'Uncategorized'} · seen in {candidate.monthCount} months ·{' '}
                    {formatMinor(candidate.amountMinor)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isPending || isAdded}
                  onClick={() => handleMakeRecurring(candidate)}
                  className={
                    isAdded
                      ? 'flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-safe/15 px-3 text-xs font-medium text-safe'
                      : 'flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-accent-to/60 bg-accent-to/10 px-3 text-xs font-medium text-accent-ink disabled:opacity-60'
                  }
                >
                  {isAdded ? (
                    <>
                      <Check size={13} />
                      Added
                    </>
                  ) : (
                    <>
                      <Repeat size={13} />
                      Make recurring
                    </>
                  )}
                </button>
              </div>
            )
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl border border-line py-3 text-sm font-medium text-muted active:bg-pressed"
        >
          Not now
        </button>
      </div>
    </div>
  )
}
