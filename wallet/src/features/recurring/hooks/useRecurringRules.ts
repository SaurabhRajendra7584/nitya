import { useLiveQuery } from 'dexie-react-hooks'
import { listRecurringRules } from '../../../db/repositories/recurring'
import type { RecurringRule } from '../../../types'

export function useRecurringRules(): RecurringRule[] | undefined {
  return useLiveQuery(() => listRecurringRules(), [])
}
