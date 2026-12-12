import { Pencil, Plus } from 'lucide-react'
import type { MonthlyIncome } from '../../../types'
import { formatMinor } from '../../../lib/currency'
import { formatMonthLabel } from '../../../lib/dates'

export function IncomeRow({
  monthKey,
  income,
  passiveIncomeMinor,
  onEdit,
}: {
  monthKey: string
  income: MonthlyIncome | undefined | null
  passiveIncomeMinor: number | undefined
  onEdit: () => void
}) {
  if (income === undefined || passiveIncomeMinor === undefined) return null

  const monthLabel = formatMonthLabel(monthKey)
  const hasAnyIncome = (income !== null && income.amountMinor > 0) || passiveIncomeMinor > 0

  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={
        hasAnyIncome ? `Edit monthly income for ${monthLabel}` : `Set monthly income for ${monthLabel}`
      }
      className="flex w-full items-center justify-between rounded-xl border border-line-soft bg-elevated px-3 py-3 text-left active:bg-pressed"
    >
      {!hasAnyIncome ? (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink">
          <Plus size={16} />
          Set monthly income
        </span>
      ) : (
        <>
          <span className="text-xs text-faint">Income</span>
          <span className="flex flex-col items-end gap-0.5">
            <span className="tabular flex items-center gap-1.5 text-sm font-medium text-muted">
              {formatMinor(income?.amountMinor ?? 0)}
              <Pencil size={14} className="text-faint" />
            </span>
            {passiveIncomeMinor > 0 && (
              <span className="tabular text-xs text-faint">
                + {formatMinor(passiveIncomeMinor)} side
              </span>
            )}
          </span>
        </>
      )}
    </button>
  )
}
