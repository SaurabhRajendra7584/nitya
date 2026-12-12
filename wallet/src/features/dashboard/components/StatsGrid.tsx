import clsx from 'clsx'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { CategoryChip } from '../../categories/components/CategoryChip'
import type { CategoryTotal } from '../lib/aggregate'

export function StatsGrid({
  remainingBalanceMinor,
  savingsRatePercent,
  dailyAverageMinor,
  highestCategory,
}: {
  remainingBalanceMinor: number | null
  savingsRatePercent: number | null
  dailyAverageMinor: number
  highestCategory: CategoryTotal | undefined
}) {
  return (
    <Card>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-faint">Remaining</p>
          {remainingBalanceMinor === null ? (
            <p className="tabular text-lg font-semibold text-faint">—</p>
          ) : (
            <p
              className={clsx(
                'tabular text-lg font-semibold',
                remainingBalanceMinor < 0 ? 'text-danger' : 'text-content',
              )}
            >
              {formatMinor(remainingBalanceMinor)}
            </p>
          )}
        </div>

        <div>
          <p className="text-xs text-faint">Savings rate</p>
          {savingsRatePercent === null ? (
            <p className="tabular text-lg font-semibold text-faint">—</p>
          ) : (
            <p
              className={clsx(
                'tabular text-lg font-semibold',
                savingsRatePercent < 0 ? 'text-danger' : 'text-content',
              )}
            >
              {savingsRatePercent}%
            </p>
          )}
        </div>

        <div>
          <p className="text-xs text-faint">Daily avg</p>
          <p className="tabular text-lg font-semibold text-content">{formatMinor(dailyAverageMinor)}</p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-faint">Top category</p>
          {highestCategory === undefined ? (
            <p className="tabular text-lg font-semibold text-faint">—</p>
          ) : (
            <div className="space-y-0.5">
              <CategoryChip category={highestCategory.category} size="sm" />
              <p className="tabular text-sm font-semibold text-muted">
                {formatMinor(highestCategory.totalMinor)}
              </p>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}
