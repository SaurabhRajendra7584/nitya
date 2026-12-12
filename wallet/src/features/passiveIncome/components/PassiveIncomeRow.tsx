import { formatMinor } from '../../../lib/currency'
import { formatShortDate } from '../../../lib/dates'
import type { PassiveIncomeEntry } from '../../../types'

export function PassiveIncomeRow({
  entry,
  onEdit,
}: {
  entry: PassiveIncomeEntry
  onEdit: () => void
}) {
  return (
    <button
      type="button"
      onClick={onEdit}
      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-pressed"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{entry.source}</p>
        <p className="text-xs text-faint">{formatShortDate(entry.date)}</p>
      </div>
      <span className="tabular shrink-0 text-sm font-medium text-safe">
        + {formatMinor(entry.amountMinor)}
      </span>
    </button>
  )
}
