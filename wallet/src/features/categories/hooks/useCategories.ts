import { useLiveQuery } from 'dexie-react-hooks'
import { listCategories } from '../../../db/repositories/categories'
import type { Category } from '../../../types'

export function useCategories(): Category[] | undefined {
  return useLiveQuery(() => listCategories(), [])
}
