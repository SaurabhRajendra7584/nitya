import { Link, useLocation } from 'react-router-dom'
import { CheckCircle2, Circle, Repeat } from 'lucide-react'
import clsx from 'clsx'
import type { Category, Expense } from '../../../types'
import { CategoryChip } from '../../categories/components/CategoryChip'
import { formatMinor } from '../../../lib/currency'
import { paymentModeLabel } from '../../../lib/paymentModes'

export function ExpenseRow({
  expense,
  category,
  selectable = false,
  selected = false,
  onToggleSelect,
}: {
  expense: Expense
  category: Category | undefined
  /** Select mode — tapping the row toggles selection instead of opening it. */
  selectable?: boolean
  selected?: boolean
  onToggleSelect?: () => void
}) {
  const location = useLocation()
  const secondaryText = expense.notes.trim() || category?.name || 'Uncategorized'

  const content = (
    <>
      {selectable &&
        (selected ? (
          <CheckCircle2 size={18} className="shrink-0 text-accent-ink" />
        ) : (
          <Circle size={18} className="shrink-0 text-faint" />
        ))}
      {category ? (
        <CategoryChip category={category} size="sm" />
      ) : (
        <span className="min-w-0 truncate text-xs font-medium text-faint">Uncategorized</span>
      )}
      <span className="min-w-0 flex-1 truncate text-xs text-faint">{secondaryText}</span>
      {expense.paymentMode && (
        <span className="shrink-0 rounded-md border border-line px-1.5 text-[10px] font-medium leading-4 text-subtle">
          {paymentModeLabel(expense.paymentMode)}
        </span>
      )}
      {expense.isRecurringInstance && (
        <Repeat
          size={12}
          aria-label="Logged automatically by a recurring rule"
          className="shrink-0 text-accent-ink/70"
        />
      )}
      <span className="tabular shrink-0 text-sm font-medium">
        {formatMinor(expense.amountMinor)}
      </span>
    </>
  )

  const className = clsx(
    'flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left transition-colors active:bg-elevated',
    selected && 'bg-accent-to/10',
  )

  if (selectable) {
    return (
      <button type="button" onClick={onToggleSelect} className={className}>
        {content}
      </button>
    )
  }

  return (
    <Link to={`/expenses/${expense.id}/edit`} state={{ backgroundLocation: location }} className={className}>
      {content}
    </Link>
  )
}
