import { useLiveQuery } from 'dexie-react-hooks'
import { listExpensesForMonth } from '../../../db/repositories/expenses'
import type { Expense } from '../../../types'

export function useExpensesForMonth(monthKey: string): Expense[] | undefined {
  return useLiveQuery(() => listExpensesForMonth(monthKey), [monthKey])
}
