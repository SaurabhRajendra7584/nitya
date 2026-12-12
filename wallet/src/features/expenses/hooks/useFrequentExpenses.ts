import { useLiveQuery } from 'dexie-react-hooks'
import { listAllExpenses } from '../../../db/repositories/expenses'
import { findFrequentExpenses, type FrequentExpense } from '../lib/frequent'
import { todayKey } from '../../../lib/dates'

export function useFrequentExpenses(): FrequentExpense[] | undefined {
  return useLiveQuery(async () => {
    const expenses = await listAllExpenses()
    return findFrequentExpenses(expenses, todayKey())
  }, [])
}
