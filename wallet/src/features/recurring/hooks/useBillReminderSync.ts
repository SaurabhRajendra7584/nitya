import { useEffect } from 'react'
import { useRecurringRules } from './useRecurringRules'
import { rescheduleBillReminders } from '../../../lib/notifications'

/**
 * Keeps the native "bill due tomorrow" notifications in step with the actual
 * rules — reconciliation moves `nextRunDate` forward every time the app is
 * opened, and a rule can be created, edited, paused or deleted at any point,
 * so this re-derives the whole schedule from scratch whenever the live query
 * changes rather than trying to patch individual notifications.
 */
export function useBillReminderSync(): void {
  const rules = useRecurringRules()

  useEffect(() => {
    if (!rules) return

    rescheduleBillReminders(rules).catch((error) => {
      console.error('Could not reschedule bill reminders:', error)
    })
  }, [rules])
}
