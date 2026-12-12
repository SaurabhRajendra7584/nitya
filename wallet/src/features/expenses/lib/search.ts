import type { Account, Category, Expense, PaymentMode } from '../../../types'
import { paymentModeLabel } from '../../../lib/paymentModes'

export interface ExpenseFilters {
  query: string
  categoryIds: Set<number>
  accountIds: Set<number>
  paymentModes: Set<PaymentMode>
  tag: string | null
  startDate: string | null
  endDate: string | null
  minAmountMinor: number | null
  maxAmountMinor: number | null
}

export function emptyFilters(): ExpenseFilters {
  return {
    query: '',
    categoryIds: new Set(),
    accountIds: new Set(),
    paymentModes: new Set(),
    tag: null,
    startDate: null,
    endDate: null,
    minAmountMinor: null,
    maxAmountMinor: null,
  }
}

export function isFiltersActive(filters: ExpenseFilters): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.categoryIds.size > 0 ||
    filters.accountIds.size > 0 ||
    filters.paymentModes.size > 0 ||
    filters.tag !== null ||
    filters.startDate !== null ||
    filters.endDate !== null ||
    filters.minAmountMinor !== null ||
    filters.maxAmountMinor !== null
  )
}

export function filterExpenses(
  expenses: Expense[],
  filters: ExpenseFilters,
  categoriesById: Map<number, Category>,
  accountsById: Map<number, Account>,
): Expense[] {
  const query = filters.query.trim().toLowerCase()

  return expenses.filter((expense) => {
    if (filters.categoryIds.size > 0 && !filters.categoryIds.has(expense.categoryId)) return false
    if (
      filters.accountIds.size > 0 &&
      (expense.accountId === null || !filters.accountIds.has(expense.accountId))
    ) {
      return false
    }
    if (
      filters.paymentModes.size > 0 &&
      (expense.paymentMode == null || !filters.paymentModes.has(expense.paymentMode))
    ) {
      return false
    }
    if (filters.tag !== null && !expense.tags.includes(filters.tag)) return false
    if (filters.startDate !== null && expense.date < filters.startDate) return false
    if (filters.endDate !== null && expense.date > filters.endDate) return false
    if (filters.minAmountMinor !== null && expense.amountMinor < filters.minAmountMinor) {
      return false
    }
    if (filters.maxAmountMinor !== null && expense.amountMinor > filters.maxAmountMinor) {
      return false
    }

    if (query) {
      const categoryName = categoriesById.get(expense.categoryId)?.name ?? ''
      const accountName = expense.accountId !== null ? (accountsById.get(expense.accountId)?.name ?? '') : ''
      const amountText = (expense.amountMinor / 100).toFixed(2)
      const haystack = [
        expense.notes,
        categoryName,
        accountName,
        paymentModeLabel(expense.paymentMode),
        amountText,
        ...expense.tags,
      ]
        .join(' ')
        .toLowerCase()

      if (!haystack.includes(query)) return false
    }

    return true
  })
}

/** Every tag currently in use, for the filter picker — sorted by frequency. */
export function collectTagCounts(expenses: Expense[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>()

  for (const expense of expenses) {
    for (const tag of expense.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }

  return Array.from(counts, ([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count)
}
