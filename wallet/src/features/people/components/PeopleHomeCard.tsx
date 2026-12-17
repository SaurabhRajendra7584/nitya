import { Link } from 'react-router-dom'
import { ChevronRight, Users } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { todayKey } from '../../../lib/dates'
import { ledgerTotals, reminderDaysLeft, type PersonSummary } from '../lib/ledger'

/**
 * The always-visible half of "keep reminding me": money still pending with
 * people sits on Home until it's settled, and anyone whose reminder date has
 * come (or gone) is named underneath.
 */
export function PeopleHomeCard({ summaries }: { summaries: PersonSummary[] | undefined }) {
  if (!summaries) return null

  const totals = ledgerTotals(summaries)
  if (totals.owedByCount === 0 && totals.owedToCount === 0) return null

  const today = todayKey()
  const dueNames = summaries
    .filter((summary) => {
      const daysLeft = reminderDaysLeft(summary.person.remindOn, summary.balanceMinor, today)
      return daysLeft !== null && daysLeft <= 0
    })
    .map((summary) => summary.person.name)

  return (
    <Link to="/people">
      <Card className="flex items-center gap-3">
        <Users size={18} className="shrink-0 text-accent-ink" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">People</p>
          <p className="text-xs text-faint">
            <span className="text-safe">Owed {formatMinor(totals.owedToUserMinor)}</span>
            {' · '}
            <span className="text-danger">Owe {formatMinor(totals.userOwesMinor)}</span>
          </p>
          {dueNames.length > 0 && (
            <p className="mt-0.5 truncate text-xs font-medium text-warn">
              Reminder due: {dueNames.slice(0, 3).join(', ')}
              {dueNames.length > 3 ? ` +${dueNames.length - 3}` : ''}
            </p>
          )}
        </div>
        <ChevronRight size={18} className="shrink-0 text-faint" />
      </Card>
    </Link>
  )
}
