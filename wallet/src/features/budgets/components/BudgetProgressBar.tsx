import type { ReactNode } from 'react'
import { Pencil } from 'lucide-react'
import clsx from 'clsx'
import { formatMinor } from '../../../lib/currency'
import { getBudgetLevel, percentUsed } from '../lib/budgetStatus'

const levelBarClass: Record<ReturnType<typeof getBudgetLevel>, string> = {
  safe: 'bg-safe',
  warning: 'bg-warn',
  danger: 'bg-danger',
}

const levelTextClass: Record<ReturnType<typeof getBudgetLevel>, string> = {
  safe: 'text-safe',
  warning: 'text-warn',
  danger: 'text-danger',
}

export function BudgetProgressBar({
  label,
  spentMinor,
  budgetMinor,
  onEdit,
  icon,
}: {
  label: string
  spentMinor: number
  budgetMinor: number | null
  onEdit: () => void
  icon?: ReactNode
}) {
  const hasBudget = budgetMinor !== null
  const percent = hasBudget ? percentUsed(spentMinor, budgetMinor) : 0
  const level = getBudgetLevel(percent)

  return (
    <button
      type="button"
      onClick={onEdit}
      className="flex w-full min-h-11 flex-col gap-2 rounded-2xl p-3 text-left transition-colors active:bg-elevated"
    >
      <div className="flex items-center gap-2">
        {icon}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
        <Pencil size={14} className="shrink-0 text-faint" />
      </div>

      {!hasBudget ? (
        <p className="text-xs text-faint">No budget set</p>
      ) : (
        <div className="space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-pressed">
            <div
              className={clsx('h-full rounded-full transition-[width]', levelBarClass[level])}
              style={{ width: `${Math.min(percent, 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="tabular text-subtle">
              {formatMinor(spentMinor)} of {formatMinor(budgetMinor)}
            </span>
            <span className={clsx('tabular font-medium', levelTextClass[level])}>
              {percent}%
            </span>
          </div>
        </div>
      )}
    </button>
  )
}
