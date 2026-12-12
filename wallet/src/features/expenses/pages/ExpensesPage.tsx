import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckSquare, Search, X } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { Toast } from '../../../components/ui/Toast'
import { groupByDay } from '../../../lib/dates'
import { formatMinor } from '../../../lib/currency'
import { confirmHaptic } from '../../../lib/haptics'
import { useMonthParam } from '../../../hooks/useMonthParam'
import { useMaxNavigableMonth } from '../../../hooks/useMaxNavigableMonth'
import { useExpensesForMonth } from '../hooks/useExpensesForMonth'
import { bulkSetCategory } from '../../../db/repositories/expenses'
import { useCategories } from '../../categories/hooks/useCategories'
import { CategoryPicker } from '../../categories/components/CategoryPicker'
import { MonthSwitcher } from '../../dashboard/components/MonthSwitcher'
import { DayGroup } from '../components/DayGroup'
import type { Category } from '../../../types'

export function ExpensesPage() {
  const [monthKey, setMonthKey] = useMonthParam()
  const maxMonthKey = useMaxNavigableMonth()
  const expenses = useExpensesForMonth(monthKey)
  const categories = useCategories()

  const [isSelectMode, setIsSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  // A different month's list is a different selection — don't carry stale ids across it.
  useEffect(() => {
    setIsSelectMode(false)
    setSelectedIds(new Set())
  }, [monthKey])

  function toggleSelected(id: number) {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function applyBulkCategory(categoryId: number) {
    const ids = Array.from(selectedIds)
    const categoryName = categories?.find((category) => category.id === categoryId)?.name ?? 'category'
    setIsSelectMode(false)
    setSelectedIds(new Set())
    try {
      await bulkSetCategory(ids, categoryId)
      confirmHaptic()
      setToastMessage(`${ids.length} expense${ids.length === 1 ? '' : 's'} set to ${categoryName}`)
    } catch {
      setToastMessage('Could not update those expenses. Try again.')
    }
  }

  const categoriesById = useMemo(() => {
    const map = new Map<number, Category>()
    for (const category of categories ?? []) {
      map.set(category.id, category)
    }
    return map
  }, [categories])

  const isLoading = expenses === undefined || categories === undefined

  if (isLoading) {
    return (
      <div className="space-y-4 px-4 pt-6">
        <h1 className="text-lg font-medium tracking-tight">Expenses</h1>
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
  const groups = groupByDay(expenses)

  return (
    <div className="space-y-4 px-4 pt-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-lg font-medium tracking-tight">Expenses</h1>
          <p className="tabular mt-2 text-3xl font-semibold">{formatMinor(monthTotalMinor)}</p>
        </div>
        <div className="flex gap-2">
          {groups.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setIsSelectMode((current) => !current)
                setSelectedIds(new Set())
              }}
              aria-label={isSelectMode ? 'Cancel selecting' : 'Select expenses to re-categorize'}
              className={
                isSelectMode
                  ? 'flex min-h-11 min-w-11 items-center justify-center rounded-full border border-accent-to/60 bg-accent-to/10 text-accent-ink'
                  : 'flex min-h-11 min-w-11 items-center justify-center rounded-full border border-line text-subtle active:bg-pressed'
              }
            >
              {isSelectMode ? <X size={18} /> : <CheckSquare size={18} />}
            </button>
          )}
          <Link
            to="/expenses/search"
            aria-label="Search expenses"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-full border border-line text-subtle active:bg-pressed"
          >
            <Search size={18} />
          </Link>
        </div>
      </div>

      <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} maxMonthKey={maxMonthKey} />

      {isSelectMode && (
        <p className="px-1 text-xs text-faint">
          {selectedIds.size === 0
            ? 'Tap expenses to select them, then pick a category to apply to all.'
            : `${selectedIds.size} selected`}
        </p>
      )}

      {groups.length === 0 ? (
        <Card className="text-faint">
          Nothing recorded this month — tap + to add an expense.
        </Card>
      ) : (
        <div className="space-y-4 pb-20">
          {groups.map((group) => (
            <DayGroup
              key={group.date}
              date={group.date}
              items={group.items}
              categoriesById={categoriesById}
              selectable={isSelectMode}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelected}
            />
          ))}
        </div>
      )}

      {isSelectMode && selectedIds.size > 0 && (
        // z-50, matching this app's sheets/modals (BottomNav is z-40) — while
        // this bar is up, it intentionally takes over where the nav would be,
        // the same way any other bottom sheet does.
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line-soft bg-surface-hi p-3 pb-safe">
          <p className="mb-2 px-1 text-xs font-medium text-faint">
            Set category for {selectedIds.size} expense{selectedIds.size === 1 ? '' : 's'}
          </p>
          <div className="scrollbar-none flex gap-2 overflow-x-auto">
            <CategoryPicker categories={categories ?? []} value={null} onChange={applyBulkCategory} />
          </div>
        </div>
      )}

      {toastMessage && <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />}
    </div>
  )
}
