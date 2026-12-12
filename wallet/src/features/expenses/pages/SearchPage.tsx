import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { ArrowLeft, Search, SlidersHorizontal, X } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { listAllExpenses } from '../../../db/repositories/expenses'
import { useCategories } from '../../categories/hooks/useCategories'
import { useAccounts } from '../../accounts/hooks/useAccounts'
import { formatMinor } from '../../../lib/currency'
import { groupByDay } from '../../../lib/dates'
import { DayGroup } from '../components/DayGroup'
import { ExpenseFilterSheet } from '../components/ExpenseFilterSheet'
import {
  collectTagCounts,
  emptyFilters,
  filterExpenses,
  isFiltersActive,
  type ExpenseFilters,
} from '../lib/search'
import type { Category } from '../../../types'

export function SearchPage() {
  const expenses = useLiveQuery(() => listAllExpenses(), [])
  const categories = useCategories()
  const accounts = useAccounts()

  const [filters, setFilters] = useState<ExpenseFilters>(emptyFilters)
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false)

  const categoriesById = useMemo(() => {
    const map = new Map<number, Category>()
    for (const category of categories ?? []) map.set(category.id, category)
    return map
  }, [categories])

  const accountsById = useMemo(() => {
    const map = new Map(accounts?.map((account) => [account.id, account]) ?? [])
    return map
  }, [accounts])

  const tags = useMemo(() => collectTagCounts(expenses ?? []), [expenses])

  const isLoading = expenses === undefined || categories === undefined

  const results = useMemo(() => {
    if (!expenses) return []
    return filterExpenses(expenses, filters, categoriesById, accountsById)
  }, [expenses, filters, categoriesById, accountsById])

  const groups = useMemo(() => groupByDay(results), [results])
  const totalMinor = results.reduce((sum, expense) => sum + expense.amountMinor, 0)
  const hasActiveFilters = isFiltersActive(filters)

  return (
    <div className="space-y-4 px-4 pt-6">
      <div className="flex items-center gap-3">
        <Link
          to="/expenses"
          aria-label="Back to Expenses"
          className="-ml-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-lg font-medium tracking-tight">Search</h1>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
          <input
            type="text"
            autoFocus
            value={filters.query}
            onChange={(event) => setFilters((current) => ({ ...current, query: event.target.value }))}
            placeholder="Search notes, category, amount, tags"
            className="w-full rounded-xl border border-line bg-surface py-2.5 pr-3 pl-9 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setIsFilterSheetOpen(true)}
          aria-label="Filter"
          className={
            hasActiveFilters
              ? 'flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-accent-to/60 bg-accent-to/10 text-accent-ink'
              : 'flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line text-subtle'
          }
        >
          <SlidersHorizontal size={18} />
        </button>
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={() => setFilters(emptyFilters())}
          className="flex items-center gap-1.5 text-xs font-medium text-accent-ink"
        >
          <X size={12} />
          Clear all filters
        </button>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((index) => (
            <Card key={index} className="h-16 animate-pulse bg-skeleton" />
          ))}
        </div>
      ) : results.length === 0 ? (
        <Card className="text-sm text-faint">
          {expenses && expenses.length === 0
            ? 'No expenses recorded yet.'
            : 'Nothing matches this search.'}
        </Card>
      ) : (
        <>
          <p className="px-1 text-xs text-faint">
            {results.length} result{results.length === 1 ? '' : 's'} · {formatMinor(totalMinor)}
          </p>
          <div className="space-y-4 pb-4">
            {groups.map((group) => (
              <DayGroup
                key={group.date}
                date={group.date}
                items={group.items}
                categoriesById={categoriesById}
              />
            ))}
          </div>
        </>
      )}

      {isFilterSheetOpen && (
        <ExpenseFilterSheet
          filters={filters}
          categories={categories ?? []}
          accounts={accounts ?? []}
          tags={tags}
          onApply={(next) => {
            setFilters(next)
            setIsFilterSheetOpen(false)
          }}
          onClose={() => setIsFilterSheetOpen(false)}
        />
      )}
    </div>
  )
}
