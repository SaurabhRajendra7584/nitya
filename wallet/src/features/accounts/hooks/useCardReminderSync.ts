import { useEffect } from 'react'
import { todayKey } from '../../../lib/dates'
import { rescheduleCardReminders } from '../../../lib/notifications'
import { upcomingDueDates } from '../lib/cardBill'
import { useAccounts } from './useAccounts'

/** Keeps the native "card bill due" reminders in step with the card accounts' due days. */
export function useCardReminderSync(): void {
  const accounts = useAccounts()

  useEffect(() => {
    if (!accounts) return

    const today = todayKey()
    const cards = accounts
      .filter((account) => account.type === 'card' && !account.isArchived && account.dueDay)
      .map((account) => ({
        accountId: account.id,
        name: account.name,
        dueDates: upcomingDueDates(account.dueDay!, today, 2),
      }))

    rescheduleCardReminders(cards).catch((error) => {
      console.error('Could not reschedule card reminders:', error)
    })
  }, [accounts])
}
