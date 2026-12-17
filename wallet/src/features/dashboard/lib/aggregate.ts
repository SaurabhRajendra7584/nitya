import { getDaysInMonth, parseISO } from 'date-fns'
import { dayOfMonthOf, monthKeyOf, todayKey } from '../../../lib/dates'
import { paymentModeLabel } from '../../../lib/paymentModes'
import type { Category, Expense, PaymentMode } from '../../../types'

export interface CategoryTotal {
  category: Category
  totalMinor: number
}

export function sumByCategory(expenses: Expense[], categories: Category[]): CategoryTotal[] {
  const categoriesById = new Map(categories.map((category) => [category.id, category]))
  const totalsByCategoryId = new Map<number, number>()

  for (const expense of expenses) {
    totalsByCategoryId.set(
      expense.categoryId,
      (totalsByCategoryId.get(expense.categoryId) ?? 0) + expense.amountMinor,
    )
  }

  const results: CategoryTotal[] = Array.from(totalsByCategoryId, ([categoryId, totalMinor]) => {
    const category =
      categoriesById.get(categoryId) ??
      ({
        id: categoryId,
        name: 'Uncategorized',
        icon: 'MoreHorizontal',
        color: '#84cc16',
        isDefault: false,
        sortOrder: 999,
        createdAt: 0,
      } satisfies Category)

    return { category, totalMinor }
  })

  return results.sort((a, b) => b.totalMinor - a.totalMinor)
}

export function topExpenses(expenses: Expense[], count: number): Expense[] {
  return [...expenses].sort((a, b) => b.amountMinor - a.amountMinor).slice(0, count)
}

export function dailyAverageMinor(totalMinor: number, monthKey: string): number {
  const today = todayKey()
  const isCurrentMonth = monthKey === monthKeyOf(today)
  const divisor = isCurrentMonth
    ? dayOfMonthOf(today)
    : getDaysInMonth(parseISO(`${monthKey}-01`))

  if (divisor <= 0) return 0

  return Math.round(totalMinor / divisor)
}

export function remainingBalanceMinor(incomeMinor: number, expenseMinor: number): number | null {
  if (incomeMinor <= 0) return null

  return incomeMinor - expenseMinor
}

export function savingsRatePercent(incomeMinor: number, expenseMinor: number): number | null {
  if (incomeMinor <= 0) return null

  return Math.round(((incomeMinor - expenseMinor) / incomeMinor) * 100)
}

export interface PaymentModeTotal {
  mode: PaymentMode | null
  label: string
  totalMinor: number
}

/** Spend per payment mode, largest first, with untagged spend last as "Not set". */
export function sumByPaymentMode(expenses: Expense[]): PaymentModeTotal[] {
  const totals = new Map<PaymentMode | null, number>()
  for (const expense of expenses) {
    const mode = expense.paymentMode ?? null
    totals.set(mode, (totals.get(mode) ?? 0) + expense.amountMinor)
  }

  const known = [...totals.entries()]
    .filter((entry): entry is [PaymentMode, number] => entry[0] !== null && entry[1] > 0)
    .map(([mode, totalMinor]) => ({ mode, label: paymentModeLabel(mode), totalMinor }))
    .sort((a, b) => b.totalMinor - a.totalMinor)

  const unsetMinor = totals.get(null) ?? 0
  return unsetMinor > 0
    ? [...known, { mode: null, label: 'Not set', totalMinor: unsetMinor }]
    : known
}
