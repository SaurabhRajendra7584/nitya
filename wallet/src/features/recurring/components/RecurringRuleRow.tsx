import { useState } from 'react'
import { Pause, Pencil, Play, Zap } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { CategoryChip } from '../../categories/components/CategoryChip'
import { logNextInstance, pauseRule, resumeRule } from '../../../db/repositories/recurring'
import { formatMinor } from '../../../lib/currency'
import { formatShortDate, todayKey } from '../../../lib/dates'
import { describeSchedule } from '../../../lib/recurrence'
import type { Category, RecurringRule } from '../../../types'

export function RecurringRuleRow({
  rule,
  category,
  onEdit,
  onError,
  onLogged,
}: {
  rule: RecurringRule
  category: Category | undefined
  onEdit: () => void
  onError: (message: string) => void
  onLogged: (label: string, date: string) => void
}) {
  const [isBusy, setIsBusy] = useState(false)

  const isExpired = !rule.isActive && rule.endDate !== null && rule.nextRunDate > rule.endDate

  async function runAction(action: () => Promise<unknown>, failureMessage: string) {
    setIsBusy(true)
    try {
      await action()
    } catch {
      onError(failureMessage)
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{rule.label}</p>
          <p className="mt-0.5 text-xs text-faint">{describeSchedule(rule)}</p>
        </div>
        <p className="tabular shrink-0 text-sm font-semibold">
          {formatMinor(rule.templateAmountMinor)}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2">
        {category ? (
          <CategoryChip category={category} size="sm" />
        ) : (
          <span className="text-xs text-faint">Category removed</span>
        )}

        <span className="shrink-0 text-xs text-faint">
          {isExpired
            ? 'Ended'
            : !rule.isActive
              ? 'Paused'
              : `Next ${formatShortDate(rule.nextRunDate)}`}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={isBusy || isExpired}
          onClick={() =>
            runAction(async () => {
              const loggedDate = await logNextInstance(rule.id, todayKey())
              if (loggedDate) onLogged(rule.label, loggedDate)
            }, `Could not log "${rule.label}". Try again.`)
          }
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line text-xs font-medium text-muted active:bg-pressed disabled:opacity-40"
        >
          <Zap size={14} />
          Log now
        </button>

        <button
          type="button"
          disabled={isBusy || isExpired}
          onClick={() =>
            runAction(
              () => (rule.isActive ? pauseRule(rule.id) : resumeRule(rule.id, todayKey())),
              `Could not update "${rule.label}". Try again.`,
            )
          }
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line text-xs font-medium text-muted active:bg-pressed disabled:opacity-40"
        >
          {rule.isActive ? <Pause size={14} /> : <Play size={14} />}
          {rule.isActive ? 'Pause' : 'Resume'}
        </button>

        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${rule.label}`}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line text-muted active:bg-pressed"
        >
          <Pencil size={14} />
        </button>
      </div>
    </Card>
  )
}
