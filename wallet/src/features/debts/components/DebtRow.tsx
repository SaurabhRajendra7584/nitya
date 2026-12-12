import { Check } from 'lucide-react'
import { formatMinor } from '../../../lib/currency'
import { formatShortDate } from '../../../lib/dates'
import { todayKey } from '../../../lib/dates'
import type { DebtWithOutstanding } from '../lib/debtStats'

export function DebtRow({
  debt,
  onEdit,
  onRepay,
}: {
  debt: DebtWithOutstanding
  onEdit: () => void
  onRepay: () => void
}) {
  const isOverdue = !debt.isSettled && debt.dueDate !== null && debt.dueDate < todayKey()

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <p className="truncate text-sm font-medium">{debt.counterparty}</p>
        <p className="text-xs text-faint">
          {formatShortDate(debt.date)}
          {debt.dueDate && (
            <span className={isOverdue ? 'text-danger' : undefined}>
              {' '}
              · due {formatShortDate(debt.dueDate)}
            </span>
          )}
        </p>
      </button>

      <div className="flex shrink-0 items-center gap-2">
        <div className="text-right">
          <p className={`tabular text-sm font-medium ${debt.type === 'lent' ? 'text-safe' : 'text-danger'}`}>
            {formatMinor(debt.outstandingMinor)}
          </p>
          {debt.paidMinor > 0 && !debt.isSettled && (
            <p className="tabular text-xs text-faint">of {formatMinor(debt.principalMinor)}</p>
          )}
        </div>

        {debt.isSettled ? (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-safe/15 text-safe">
            <Check size={14} />
          </span>
        ) : (
          <button
            type="button"
            onClick={onRepay}
            className="min-h-8 rounded-full border border-line px-3 text-xs font-medium text-muted active:bg-pressed"
          >
            Repay
          </button>
        )}
      </div>
    </div>
  )
}
