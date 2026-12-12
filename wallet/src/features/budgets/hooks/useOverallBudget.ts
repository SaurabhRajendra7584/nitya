import { useLiveQuery } from 'dexie-react-hooks'
import { getOverallBudget } from '../../../db/repositories/budgets'
import type { Budget } from '../../../types'

export function useOverallBudget(): Budget | undefined | null {
  return useLiveQuery(async () => (await getOverallBudget()) ?? null, [])
}
