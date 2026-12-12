import { useLiveQuery } from 'dexie-react-hooks'
import { listExpensesBetween } from '../../../db/repositories/expenses'
import { monthKeyOf, shiftMonth } from '../../../lib/dates'

export interface MonthlyTotal {
  monthKey: string
  totalMinor: number
}

export function useMonthlyTrend(endMonthKey: string, months = 6): MonthlyTotal[] | undefined {
  const startMonthKey = shiftMonth(endMonthKey, -(months - 1))

  const expenses = useLiveQuery(
    () => listExpensesBetween(`${startMonthKey}-01`, `${endMonthKey}-31`),
    [startMonthKey, endMonthKey],
  )

  if (expenses === undefined) {
    return undefined
  }

  const totalsByMonth = new Map<string, number>()
  for (let i = 0; i < months; i++) {
    totalsByMonth.set(shiftMonth(startMonthKey, i), 0)
  }

  for (const expense of expenses) {
    const key = monthKeyOf(expense.date)
    totalsByMonth.set(key, (totalsByMonth.get(key) ?? 0) + expense.amountMinor)
  }

  const result: MonthlyTotal[] = []
  for (let i = 0; i < months; i++) {
    const monthKey = shiftMonth(startMonthKey, i)
    result.push({ monthKey, totalMinor: totalsByMonth.get(monthKey) ?? 0 })
  }

  return result
}
