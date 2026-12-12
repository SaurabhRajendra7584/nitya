import { useLiveQuery } from 'dexie-react-hooks'
import { listCategoryBudgets } from '../../../db/repositories/budgets'
import type { Budget } from '../../../types'

export function useCategoryBudgets(): Budget[] | undefined {
  return useLiveQuery(() => listCategoryBudgets(), [])
}
