import { useLiveQuery } from 'dexie-react-hooks'
import { getLatestExpenseDate } from '../db/repositories/expenses'
import { monthKeyOf, todayKey } from '../lib/dates'

/**
 * The furthest month the switchers allow. Normally that's the current month —
 * but an expense dated ahead (a scheduled bill, say) would otherwise be
 * impossible to reach and look like it had vanished.
 */
export function useMaxNavigableMonth(): string {
  const latestExpenseDate = useLiveQuery(() => getLatestExpenseDate(), [])
  const currentMonth = monthKeyOf(todayKey())

  if (!latestExpenseDate) return currentMonth

  const latestMonth = monthKeyOf(latestExpenseDate)
  return latestMonth > currentMonth ? latestMonth : currentMonth
}
