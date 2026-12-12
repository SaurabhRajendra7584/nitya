import { Link } from 'react-router-dom'
import { ChevronRight, HandCoins } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import type { DebtTotals } from '../../debts/lib/debtStats'

/** Surfaces the Debts page's numbers on Home so they aren't an island the user has to remember to check. */
export function DebtsSummaryCard({ totals }: { totals: DebtTotals | undefined }) {
  if (!totals || (totals.totalCreditMinor === 0 && totals.totalDebtMinor === 0)) return null

  return (
    <Link to="/debts">
      <Card className="flex items-center gap-3">
        <HandCoins size={18} className="shrink-0 text-accent-ink" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Debts &amp; loans</p>
          <p className="text-xs text-faint">
            <span className="text-safe">Owed {formatMinor(totals.totalCreditMinor)}</span>
            {' · '}
            <span className="text-danger">Owe {formatMinor(totals.totalDebtMinor)}</span>
          </p>
        </div>
        <ChevronRight size={18} className="shrink-0 text-faint" />
      </Card>
    </Link>
  )
}
