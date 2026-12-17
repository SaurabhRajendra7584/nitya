import { getDaysInMonth, parseISO } from 'date-fns'
import { dayOfMonthOf, monthKeyOf, todayKey } from '../../../lib/dates'
import { paymentModeLabel } from '../../../lib/paymentModes'
import type { Category, Expense } from '../../../types'

export interface ReportCategoryRow {
  name: string
  totalMinor: number
  sharePercent: number
  previousMinor: number
}

export interface ReportModeRow {
  label: string
  totalMinor: number
  sharePercent: number
}

export interface ReportTopExpense {
  date: string
  label: string
  amountMinor: number
}

export interface MonthlyReport {
  monthKey: string
  expenseCount: number
  totalMinor: number
  previousTotalMinor: number
  /** Null when last month had nothing to compare against. */
  changePercent: number | null
  dailyAverageMinor: number
  incomeMinor: number
  savingsRatePercent: number | null
  categories: ReportCategoryRow[]
  paymentModes: ReportModeRow[]
  topExpenses: ReportTopExpense[]
  budget: { amountMinor: number; percentUsed: number } | null
}

const TOP_COUNT = 5

function sum(expenses: Expense[]): number {
  return expenses.reduce((total, expense) => total + expense.amountMinor, 0)
}

function share(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0
}

export function buildMonthlyReport(input: {
  monthKey: string
  expenses: Expense[]
  previousExpenses: Expense[]
  categories: Category[]
  incomeMinor: number
  overallBudgetMinor: number | null
}): MonthlyReport {
  const { monthKey, expenses, previousExpenses, categories, incomeMinor, overallBudgetMinor } = input
  const totalMinor = sum(expenses)
  const previousTotalMinor = sum(previousExpenses)

  const categoryName = new Map(categories.map((category) => [category.id, category.name]))
  const byCategory = new Map<number, number>()
  const previousByCategory = new Map<number, number>()
  for (const expense of expenses) {
    byCategory.set(expense.categoryId, (byCategory.get(expense.categoryId) ?? 0) + expense.amountMinor)
  }
  for (const expense of previousExpenses) {
    previousByCategory.set(
      expense.categoryId,
      (previousByCategory.get(expense.categoryId) ?? 0) + expense.amountMinor,
    )
  }

  const categoryRows = [...byCategory.entries()]
    .map(([id, total]) => ({
      name: categoryName.get(id) ?? 'Uncategorized',
      totalMinor: total,
      sharePercent: share(total, totalMinor),
      previousMinor: previousByCategory.get(id) ?? 0,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor)

  const byMode = new Map<string, number>()
  for (const expense of expenses) {
    const label = paymentModeLabel(expense.paymentMode) || 'Not set'
    byMode.set(label, (byMode.get(label) ?? 0) + expense.amountMinor)
  }
  const modeRows = [...byMode.entries()]
    .map(([label, total]) => ({ label, totalMinor: total, sharePercent: share(total, totalMinor) }))
    .sort((a, b) => b.totalMinor - a.totalMinor)

  const topExpenses = [...expenses]
    .sort((a, b) => b.amountMinor - a.amountMinor)
    .slice(0, TOP_COUNT)
    .map((expense) => ({
      date: expense.date,
      label: expense.notes.trim() || categoryName.get(expense.categoryId) || 'Expense',
      amountMinor: expense.amountMinor,
    }))

  const today = todayKey()
  const daysElapsed =
    monthKey === monthKeyOf(today) ? dayOfMonthOf(today) : getDaysInMonth(parseISO(`${monthKey}-01`))

  return {
    monthKey,
    expenseCount: expenses.length,
    totalMinor,
    previousTotalMinor,
    changePercent:
      previousTotalMinor > 0 ? Math.round(((totalMinor - previousTotalMinor) / previousTotalMinor) * 100) : null,
    dailyAverageMinor: daysElapsed > 0 ? Math.round(totalMinor / daysElapsed) : 0,
    incomeMinor,
    savingsRatePercent:
      incomeMinor > 0 ? Math.round(((incomeMinor - totalMinor) / incomeMinor) * 100) : null,
    categories: categoryRows,
    paymentModes: modeRows,
    topExpenses,
    budget:
      overallBudgetMinor !== null && overallBudgetMinor > 0
        ? { amountMinor: overallBudgetMinor, percentUsed: share(totalMinor, overallBudgetMinor) }
        : null,
  }
}
