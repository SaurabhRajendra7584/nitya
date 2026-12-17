import { useEffect } from 'react'
import { usePeopleSummaries } from './usePeople'
import { syncLedgerReminders } from '../lib/ledgerReminders'

/** Keeps the native reminders for money with people in step with the ledger — re-derived from scratch on every change. */
export function useLedgerReminderSync(): void {
  const summaries = usePeopleSummaries()

  useEffect(() => {
    if (!summaries) return

    syncLedgerReminders(summaries).catch((error) => {
      console.error('Could not reschedule people reminders:', error)
    })
  }, [summaries])
}
