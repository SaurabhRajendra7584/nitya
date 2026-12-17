import { useLiveQuery } from 'dexie-react-hooks'
import { listCategories } from '../../../db/repositories/categories'
import { getOverallBudget } from '../../../db/repositories/budgets'
import { listExpensesForMonth } from '../../../db/repositories/expenses'
import { getIncomeForMonth } from '../../../db/repositories/income'
import { sumPassiveIncomeForMonth } from '../../../db/repositories/passiveIncome'
import { shiftMonth } from '../../../lib/dates'
import { buildMonthlyReport, type MonthlyReport } from '../lib/monthlyReport'

export function useMonthlyReport(monthKey: string): MonthlyReport | undefined {
  return useLiveQuery(async () => {
    const [expenses, previousExpenses, categories, income, passiveMinor, budget] = await Promise.all([
      listExpensesForMonth(monthKey),
      listExpensesForMonth(shiftMonth(monthKey, -1)),
      listCategories(),
      getIncomeForMonth(monthKey),
      sumPassiveIncomeForMonth(monthKey),
      getOverallBudget(),
    ])

    return buildMonthlyReport({
      monthKey,
      expenses,
      previousExpenses,
      categories,
      // Same definition as the Home screen: main income plus the passive-income ledger.
      incomeMinor: (income?.amountMinor ?? 0) + passiveMinor,
      overallBudgetMinor: budget?.amountMinor ?? null,
    })
  }, [monthKey])
}
