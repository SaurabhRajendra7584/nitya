import { db } from '../../../db/db'
import { getCategoryBudget, getOverallBudget } from '../../../db/repositories/budgets'
import { listExpensesForMonth } from '../../../db/repositories/expenses'
import { pushBudgetAlert } from '../../../lib/notifications'
import { formatMinor } from '../../../lib/currency'
import { formatMonthLabel, monthKeyOf, todayKey } from '../../../lib/dates'
import { getBudgetLevel, percentUsed } from './budgetStatus'
import type { Budget } from '../../../types'

function describe(label: string, spentMinor: number, budget: Budget): string | null {
  // Compared in minor units, not via the rounded percent: 99.6% rounds to 100
  // and would otherwise read as "over budget by -₹0.40".
  if (spentMinor > budget.amountMinor) {
    return `${label} over budget by ${formatMinor(spentMinor - budget.amountMinor)}`
  }
  const percent = percentUsed(spentMinor, budget.amountMinor)
  if (getBudgetLevel(percent) !== 'safe') {
    return `${label}: ${percent}% of budget used`
  }
  return null
}

/**
 * Run right after an expense is saved: returns a warning when that expense's
 * month is at or past 80% of its category budget or the overall budget, so the
 * moment of overspending is noticed instead of discovered on the Budgets tab.
 * The category is checked first because it's the more specific signal.
 */
export async function checkBudgetAfterSave(date: string, categoryId: number): Promise<string | null> {
  const warning = await findBudgetWarning(date, categoryId)
  // Also pushed as a real phone notification (native app only, can be switched off in Account).
  if (warning) void pushBudgetAlert(warning)
  return warning
}

async function findBudgetWarning(date: string, categoryId: number): Promise<string | null> {
  const [categoryBudget, overallBudget] = await Promise.all([
    getCategoryBudget(categoryId),
    getOverallBudget(),
  ])
  if (!categoryBudget && !overallBudget) return null

  const monthKey = monthKeyOf(date)
  const expenses = await listExpensesForMonth(monthKey)
  const pastMonthLabel = monthKey === monthKeyOf(todayKey()) ? null : formatMonthLabel(monthKey)

  if (categoryBudget) {
    const spent = expenses
      .filter((expense) => expense.categoryId === categoryId)
      .reduce((sum, expense) => sum + expense.amountMinor, 0)
    const categoryName = (await db.categories.get(categoryId))?.name ?? 'Category'
    const label = pastMonthLabel ? `${categoryName} (${pastMonthLabel})` : categoryName
    const warning = describe(label, spent, categoryBudget)
    if (warning) return warning
  }

  if (overallBudget) {
    const spent = expenses.reduce((sum, expense) => sum + expense.amountMinor, 0)
    return describe(pastMonthLabel ?? 'This month', spent, overallBudget)
  }

  return null
}
