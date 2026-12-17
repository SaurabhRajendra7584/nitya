import { TrendingUp } from 'lucide-react'
import clsx from 'clsx'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'

export function ForecastCard({
  projectedMinor,
  budgetMinor,
  incomeMinor,
}: {
  projectedMinor: number
  budgetMinor: number | null
  incomeMinor: number
}) {
  const limit = budgetMinor ?? (incomeMinor > 0 ? incomeMinor : null)
  const limitName = budgetMinor !== null ? 'budget' : 'income'
  const diff = limit === null ? null : projectedMinor - limit

  return (
    <Card className="flex items-start gap-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-elevated text-accent-ink">
        <TrendingUp size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-faint">Month-end forecast</p>
        <p className="tabular text-xl font-semibold">{formatMinor(projectedMinor)}</p>
        <p className="text-xs text-subtle">At your current pace, by the last day of the month.</p>
        {diff !== null && (
          <p className={clsx('tabular mt-1 text-xs font-medium', diff > 0 ? 'text-danger' : 'text-safe')}>
            {diff > 0
              ? `${formatMinor(diff)} over your ${limitName}`
              : `${formatMinor(-diff)} under your ${limitName}`}
          </p>
        )}
      </div>
    </Card>
  )
}
