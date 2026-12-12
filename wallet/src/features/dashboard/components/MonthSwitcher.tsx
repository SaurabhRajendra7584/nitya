import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatMonthLabel, monthKeyOf, shiftMonth, todayKey } from '../../../lib/dates'

export function MonthSwitcher({
  monthKey,
  onChange,
  maxMonthKey,
}: {
  monthKey: string
  onChange: (next: string) => void
  maxMonthKey?: string
}) {
  const isAtLatestMonth = monthKey >= (maxMonthKey ?? monthKeyOf(todayKey()))

  return (
    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={() => onChange(shiftMonth(monthKey, -1))}
        aria-label="Previous month"
        className="-ml-2 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
      >
        <ChevronLeft size={20} />
      </button>

      <p className="text-sm font-medium tracking-tight">{formatMonthLabel(monthKey)}</p>

      <button
        type="button"
        onClick={() => onChange(shiftMonth(monthKey, 1))}
        disabled={isAtLatestMonth}
        aria-label="Next month"
        className="-mr-2 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed disabled:pointer-events-none disabled:opacity-30"
      >
        <ChevronRight size={20} />
      </button>
    </div>
  )
}
