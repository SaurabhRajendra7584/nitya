import type { Category, Expense } from '../../../types'
import { formatDayHeading } from '../../../lib/dates'
import { formatMinor } from '../../../lib/currency'
import { Card } from '../../../components/ui/Card'
import { ExpenseRow } from './ExpenseRow'

export function DayGroup({
  date,
  items,
  categoriesById,
  selectable = false,
  selectedIds,
  onToggleSelect,
}: {
  date: string
  items: Expense[]
  categoriesById: Map<number, Category>
  selectable?: boolean
  selectedIds?: Set<number>
  onToggleSelect?: (id: number) => void
}) {
  const subtotalMinor = items.reduce((sum, item) => sum + item.amountMinor, 0)

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between px-1">
        <p className="text-xs font-medium text-faint">{formatDayHeading(date)}</p>
        <p className="tabular text-xs font-medium text-faint">{formatMinor(subtotalMinor)}</p>
      </div>
      <Card className="!py-0 divide-y divide-line-soft">
        {items.map((expense) => (
          <ExpenseRow
            key={expense.id}
            expense={expense}
            category={categoriesById.get(expense.categoryId)}
            selectable={selectable}
            selected={selectedIds?.has(expense.id)}
            onToggleSelect={() => onToggleSelect?.(expense.id)}
          />
        ))}
      </Card>
    </div>
  )
}
