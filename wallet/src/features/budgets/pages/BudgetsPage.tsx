import { useMemo, useState } from 'react'
import { Card } from '../../../components/ui/Card'
import { getDaysInMonth, parseISO } from 'date-fns'
import { todayKey, monthKeyOf } from '../../../lib/dates'
import { formatMinor } from '../../../lib/currency'
import { useMonthParam } from '../../../hooks/useMonthParam'
import { useMaxNavigableMonth } from '../../../hooks/useMaxNavigableMonth'
import { MonthSwitcher } from '../../dashboard/components/MonthSwitcher'
import { useExpensesForMonth } from '../../expenses/hooks/useExpensesForMonth'
import { useCategories } from '../../categories/hooks/useCategories'
import { CategoryChip } from '../../categories/components/CategoryChip'
import { dailyAverageMinor, sumByCategory } from '../../dashboard/lib/aggregate'
import { useOverallBudget } from '../hooks/useOverallBudget'
import { useCategoryBudgets } from '../hooks/useCategoryBudgets'
import { BudgetProgressBar } from '../components/BudgetProgressBar'
import { BudgetFormSheet } from '../components/BudgetFormSheet'
import {
  setOverallBudget,
  setCategoryBudget,
  clearOverallBudget,
  clearCategoryBudget,
} from '../../../db/repositories/budgets'
import type { Budget } from '../../../types'

type EditingTarget =
  | { scope: 'overall' }
  | { scope: 'category'; categoryId: number; categoryName: string }

export function BudgetsPage() {
  // Budget amounts are standing monthly limits, so a past month is measured
  // against today's limits — good enough to see where a month went over.
  const [monthKey, setMonthKey] = useMonthParam()
  const maxMonthKey = useMaxNavigableMonth()
  const isCurrentMonth = monthKey === monthKeyOf(todayKey())
  const expenses = useExpensesForMonth(monthKey)
  const categories = useCategories()
  const overallBudget = useOverallBudget()
  const categoryBudgets = useCategoryBudgets()

  const [editingBudget, setEditingBudget] = useState<EditingTarget | null>(null)

  const categoryBudgetsByCategoryId = useMemo(() => {
    const map = new Map<number, Budget>()
    for (const budget of categoryBudgets ?? []) {
      if (budget.categoryId !== null) {
        map.set(budget.categoryId, budget)
      }
    }
    return map
  }, [categoryBudgets])

  const isLoading =
    expenses === undefined ||
    categories === undefined ||
    overallBudget === undefined ||
    categoryBudgets === undefined

  if (isLoading) {
    return (
      <div className="space-y-4 px-4 pt-6">
        <h1 className="text-lg font-medium tracking-tight">Budgets</h1>
        <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} maxMonthKey={maxMonthKey} />
        <div className="space-y-3">
          {[0, 1, 2].map((index) => (
            <Card key={index} className="h-20 animate-pulse bg-skeleton" />
          ))}
        </div>
      </div>
    )
  }

  const monthTotalMinor = expenses.reduce((sum, expense) => sum + expense.amountMinor, 0)

  // Straight-line projection from the daily average so far — only meaningful
  // while the month is still running and there's a limit to compare against.
  const overallBudgetMinor = overallBudget?.amountMinor ?? null
  const projectedMinor = isCurrentMonth
    ? dailyAverageMinor(monthTotalMinor, monthKey) * getDaysInMonth(parseISO(`${monthKey}-01`))
    : null

  // Every category gets a row, not just the ones already spent from this
  // month — a budget you can only set after overspending isn't a budget.
  // Highest spend first, then the categories' own order for the untouched rest.
  const spentByCategoryId = new Map(
    sumByCategory(expenses, categories).map((entry) => [entry.category.id, entry.totalMinor]),
  )
  const categoryRows = categories
    .map((category) => ({
      category,
      spentMinor: spentByCategoryId.get(category.id) ?? 0,
    }))
    .sort((a, b) => b.spentMinor - a.spentMinor || a.category.sortOrder - b.category.sortOrder)

  return (
    <div className="space-y-4 px-4 pt-6">
      <h1 className="text-lg font-medium tracking-tight">Budgets</h1>

      <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} maxMonthKey={maxMonthKey} />

      <Card>
        <BudgetProgressBar
          label="Overall"
          spentMinor={monthTotalMinor}
          budgetMinor={overallBudgetMinor}
          onEdit={() => setEditingBudget({ scope: 'overall' })}
        />
        {projectedMinor !== null && overallBudgetMinor !== null && monthTotalMinor > 0 && (
          <p
            className={
              projectedMinor > overallBudgetMinor
                ? 'mt-2 px-1 text-xs text-warn'
                : 'mt-2 px-1 text-xs text-faint'
            }
          >
            At this pace: {formatMinor(projectedMinor)} by month-end
            {projectedMinor > overallBudgetMinor
              ? ` (${formatMinor(projectedMinor - overallBudgetMinor)} over)`
              : ''}
          </p>
        )}
      </Card>

      <div className="space-y-2">
        <h2 className="text-sm font-medium text-subtle">By category</h2>
        {categoryRows.length === 0 ? (
          <Card className="text-sm text-faint">No categories yet.</Card>
        ) : (
          <Card className="divide-y divide-line-soft p-0">
            {categoryRows.map(({ category, spentMinor }) => (
              <div key={category.id} className="px-1">
                <BudgetProgressBar
                  label={category.name}
                  spentMinor={spentMinor}
                  budgetMinor={categoryBudgetsByCategoryId.get(category.id)?.amountMinor ?? null}
                  icon={<CategoryChip category={category} size="sm" />}
                  onEdit={() =>
                    setEditingBudget({
                      scope: 'category',
                      categoryId: category.id,
                      categoryName: category.name,
                    })
                  }
                />
              </div>
            ))}
          </Card>
        )}
      </div>

      {editingBudget?.scope === 'overall' && (
        <BudgetFormSheet
          title="Overall budget"
          currentAmountMinor={overallBudget?.amountMinor ?? null}
          onSave={(amountMinor) => setOverallBudget(amountMinor)}
          onClear={() => clearOverallBudget()}
          onClose={() => setEditingBudget(null)}
        />
      )}

      {editingBudget?.scope === 'category' && (
        <BudgetFormSheet
          title={`${editingBudget.categoryName} budget`}
          currentAmountMinor={
            categoryBudgetsByCategoryId.get(editingBudget.categoryId)?.amountMinor ?? null
          }
          onSave={(amountMinor) => setCategoryBudget(editingBudget.categoryId, amountMinor)}
          onClear={() => clearCategoryBudget(editingBudget.categoryId)}
          onClose={() => setEditingBudget(null)}
        />
      )}
    </div>
  )
}
