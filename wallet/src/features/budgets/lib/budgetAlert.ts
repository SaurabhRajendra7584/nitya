import { db } from '../../../db/db'
import { getCategoryBudget, getOverallBudget } from '../../../db/repositories/budgets'
import { listExpensesForMonth } from '../../../db/repositories/expenses'
import { formatMinor } from '../../../lib/currency'
import { monthKeyOf } from '../../../lib/dates'
import { getBudgetLevel, percentUsed } from './budgetStatus'
import type { Budget } from '../../../types'

function describe(label: string, spentMinor: number, budget: Budget): string | null {
  const percent = percentUsed(spentMinor, budget.amountMinor)
  const level = getBudgetLevel(percent)

  if (level === 'danger') {
    return `${label} over budget by ${formatMinor(spentMinor - budget.amountMinor)}`
  }
  if (level === 'warning') {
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
  const [categoryBudget, overallBudget] = await Promise.all([
    getCategoryBudget(categoryId),
    getOverallBudget(),
  ])
  if (!categoryBudget && !overallBudget) return null

  const expenses = await listExpensesForMonth(monthKeyOf(date))

  if (categoryBudget) {
    const spent = expenses
      .filter((expense) => expense.categoryId === categoryId)
      .reduce((sum, expense) => sum + expense.amountMinor, 0)
    const categoryName = (await db.categories.get(categoryId))?.name ?? 'Category'
    const warning = describe(categoryName, spent, categoryBudget)
    if (warning) return warning
  }

  if (overallBudget) {
    const spent = expenses.reduce((sum, expense) => sum + expense.amountMinor, 0)
    return describe('This month', spent, overallBudget)
  }

  return null
}
