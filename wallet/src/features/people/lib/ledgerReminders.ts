import { listAllPersonEntries, listPeople } from '../../../db/repositories/people'
import {
  cancelWeeklyLedgerReminder,
  reschedulePersonReminders,
  scheduleWeeklyLedgerReminder,
  type PersonReminder,
} from '../../../lib/notifications'
import { reminderMessage, summarizePeople, weeklySummaryMessage, type PersonSummary } from './ledger'

const WEEKLY_KEY = 'expense-tracker:people-weekly-reminder'

export function isWeeklyLedgerReminderEnabled(): boolean {
  try {
    return window.localStorage.getItem(WEEKLY_KEY) === '1'
  } catch {
    return false
  }
}

export function setWeeklyLedgerReminderEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(WEEKLY_KEY, enabled ? '1' : '0')
  } catch {
    // Non-fatal: the choice just won't persist.
  }
}

/** One reminder per person who still has something pending and a date set. */
export function buildPersonReminders(summaries: PersonSummary[]): PersonReminder[] {
  return summaries.flatMap((summary) => {
    const { remindOn } = summary.person
    if (remindOn === null || summary.balanceMinor === 0) return []

    const { title, body } = reminderMessage(summary)
    return [{ personId: summary.person.id, date: remindOn, title, body }]
  })
}

/**
 * Brings every native notification for this feature in step with the ledger:
 * the per-person date reminders are always replaced wholesale, and the Sunday
 * summary is scheduled (or cancelled, when nothing is pending) according to
 * the switch. Both are no-ops on web.
 */
export async function syncLedgerReminders(summaries: PersonSummary[]): Promise<void> {
  await reschedulePersonReminders(buildPersonReminders(summaries))

  const summary = isWeeklyLedgerReminderEnabled() ? weeklySummaryMessage(summaries) : null
  if (summary) await scheduleWeeklyLedgerReminder(summary.title, summary.body)
  else await cancelWeeklyLedgerReminder()
}

/** Same as syncLedgerReminders, reading the ledger fresh — for callers (a permission just granted, a switch just flipped) that don't hold it. */
export async function resyncLedgerReminders(): Promise<void> {
  const [people, entries] = await Promise.all([listPeople(), listAllPersonEntries()])
  await syncLedgerReminders(summarizePeople(people, entries))
}
