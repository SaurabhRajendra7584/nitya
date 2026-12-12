import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { addDays, parseISO } from 'date-fns'
import type { RecurringRule } from '../types'

// Reminders only exist in the installed Android app: a browser tab can't fire
// a notification once closed, and Capacitor's web shim for this plugin would
// otherwise silently pop a permission prompt in a build that never promised
// one. Every exported function is a no-op on web.
const isNative = () => Capacitor.isNativePlatform()

const DAILY_REMINDER_ID = 1
const BACKUP_NUDGE_ID = 2
const BILL_ID_BASE = 10_000
const BILL_IDS_STORAGE_KEY = 'expense-tracker:notif-bill-ids'
const BILL_REMINDER_HOUR = 9
const LOOKAHEAD_DAYS = 30

function billNotificationId(ruleId: number): number {
  return BILL_ID_BASE + ruleId
}

export async function hasNotificationPermission(): Promise<boolean> {
  if (!isNative()) return false
  const { display } = await LocalNotifications.checkPermissions()
  return display === 'granted'
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNative()) return false
  const { display } = await LocalNotifications.requestPermissions()
  return display === 'granted'
}

export async function scheduleDailyReminder(hour: number, minute: number): Promise<void> {
  if (!isNative()) return

  await LocalNotifications.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] })
  await LocalNotifications.schedule({
    notifications: [
      {
        id: DAILY_REMINDER_ID,
        title: 'Log today’s expenses',
        body: 'A minute now beats reconstructing the week from memory later.',
        schedule: { on: { hour, minute }, allowWhileIdle: true },
      },
    ],
  })
}

export async function cancelDailyReminder(): Promise<void> {
  if (!isNative()) return
  await LocalNotifications.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] })
}

/**
 * Replaces every previously-scheduled bill reminder with a fresh set derived
 * from the rules' current `nextRunDate`s — cheaper and more correct than
 * trying to diff the old schedule, since a rule's due date shifts every time
 * reconciliation runs. The previous id list is what makes the "replace" side
 * possible: LocalNotifications has no "cancel all mine" call, only
 * cancel-by-id, so the ids handed out last time have to be remembered.
 */
export async function rescheduleBillReminders(rules: RecurringRule[]): Promise<void> {
  if (!isNative()) return

  const previousIds = readBillIds()
  if (previousIds.length > 0) {
    await LocalNotifications.cancel({ notifications: previousIds.map((id) => ({ id })) })
  }

  const now = Date.now()
  const horizon = addDays(new Date(), LOOKAHEAD_DAYS)

  const upcoming = rules
    .filter((rule) => rule.isActive)
    .map((rule) => {
      const dueDate = parseISO(rule.nextRunDate)
      const reminderAt = addDays(dueDate, -1)
      reminderAt.setHours(BILL_REMINDER_HOUR, 0, 0, 0)
      return { rule, dueDate, reminderAt }
    })
    .filter(({ reminderAt, dueDate }) => reminderAt.getTime() > now && dueDate <= horizon)

  if (upcoming.length > 0) {
    await LocalNotifications.schedule({
      notifications: upcoming.map(({ rule, reminderAt }) => ({
        id: billNotificationId(rule.id),
        title: `${rule.label} is due tomorrow`,
        body: `Scheduled for ${rule.nextRunDate} — logged automatically when you next open the app.`,
        schedule: { at: reminderAt, allowWhileIdle: true },
      })),
    })
  }

  writeBillIds(upcoming.map(({ rule }) => billNotificationId(rule.id)))
}

export async function cancelBillReminders(): Promise<void> {
  if (!isNative()) return
  const ids = readBillIds()
  if (ids.length > 0) {
    await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) })
  }
  writeBillIds([])
}

function readBillIds(): number[] {
  try {
    const raw = window.localStorage.getItem(BILL_IDS_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'number') : []
  } catch {
    return []
  }
}

function writeBillIds(ids: number[]): void {
  try {
    window.localStorage.setItem(BILL_IDS_STORAGE_KEY, JSON.stringify(ids))
  } catch {
    // Non-fatal — worst case the next reschedule can't cancel these by id.
  }
}

/** Nudges toward a fresh export exactly `daysFromNow` after this call — call it right after every successful backup. */
export async function scheduleBackupNudge(daysFromNow: number): Promise<void> {
  if (!isNative()) return

  const at = addDays(new Date(), daysFromNow)
  at.setHours(10, 0, 0, 0)

  await LocalNotifications.cancel({ notifications: [{ id: BACKUP_NUDGE_ID }] })
  await LocalNotifications.schedule({
    notifications: [
      {
        id: BACKUP_NUDGE_ID,
        title: 'Back up your expenses',
        body: 'Everything here lives only on this phone. Export a backup in case that changes.',
        schedule: { at, allowWhileIdle: true },
      },
    ],
  })
}
