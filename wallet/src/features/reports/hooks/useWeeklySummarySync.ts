import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../../db/db'
import { syncWeeklySpendSummary } from '../lib/weeklySummary'

/** Re-plans the Sunday summary whenever expenses change (and once at launch). */
export function useWeeklySummarySync(): void {
  const signature = useLiveQuery(async () => {
    const rows = await db.expenses.toArray()
    return `${rows.length}:${rows.reduce((max, row) => Math.max(max, row.updatedAt), 0)}`
  }, [])

  useEffect(() => {
    if (signature === undefined) return
    syncWeeklySpendSummary().catch((error) => console.error('Could not plan the weekly summary:', error))
  }, [signature])
}
