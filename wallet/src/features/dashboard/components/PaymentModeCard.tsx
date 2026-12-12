import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import type { PaymentModeTotal } from '../lib/aggregate'

/**
 * How the month was paid — Cash vs Card vs UPI vs PSH. Hidden until at least
 * one expense this month has a mode, so it never shows as one big "Not set" bar.
 */
export function PaymentModeCard({ totals }: { totals: PaymentModeTotal[] }) {
  if (!totals.some((entry) => entry.mode !== null)) return null

  const grandTotalMinor = totals.reduce((sum, entry) => sum + entry.totalMinor, 0)

  return (
    <div className="space-y-1">
      <p className="px-1 text-xs font-medium text-faint">Paid by</p>
      <Card className="space-y-3">
        {totals.map((entry) => {
          const percent = grandTotalMinor > 0 ? Math.round((entry.totalMinor / grandTotalMinor) * 100) : 0
          return (
            <div key={entry.mode ?? 'none'}>
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <span className={entry.mode === null ? 'text-faint' : 'font-medium'}>{entry.label}</span>
                <span className="tabular">
                  {formatMinor(entry.totalMinor)}{' '}
                  <span className="text-xs text-faint">{percent}%</span>
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-line-soft">
                <div
                  className={
                    entry.mode === null
                      ? 'h-full rounded-full bg-faint/40'
                      : 'h-full rounded-full bg-gradient-to-r from-accent-from to-accent-to'
                  }
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          )
        })}
      </Card>
    </div>
  )
}
