import { useLiveQuery } from 'dexie-react-hooks'
import { getIncomeForMonth } from '../../../db/repositories/income'
import type { MonthlyIncome } from '../../../types'

export function useMonthlyIncome(monthKey: string): MonthlyIncome | undefined | null {
  return useLiveQuery(async () => (await getIncomeForMonth(monthKey)) ?? null, [monthKey])
}
