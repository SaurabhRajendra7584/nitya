import { Capacitor } from '@capacitor/core'
import { LocalNotifications, Weekday } from '@capacitor/local-notifications'
import { addDays, parseISO } from 'date-fns'
import type { RecurringRule } from '../types'

// Reminders only exist in the installed Android app: a browser tab can't fire
// a notification once closed, and Capacitor's web shim for this plugin would
// otherwise silently pop a permission prompt in a build that never promised
// one. Every exported function is a no-op on web.
const isNative = () => Capacitor.isNativePlatform()

const CHANNEL_ID = 'mywallet-reminders'
const BUDGET_PUSH_KEY = 'expense-tracker:budget-push'
const INSTANT_ID_BASE = 40_000
const NOTIFICATION_STYLE = { channelId: CHANNEL_ID, iconColor: '#6366f1' } as const

const DAILY_REMINDER_ID = 1
const BACKUP_NUDGE_ID = 2
const WEEKLY_LEDGER_ID = 3
const BILL_ID_BASE = 10_000
const CARD_ID_BASE = 20_000
const CARD_IDS_STORAGE_KEY = 'expense-tracker:notif-card-ids'
const PERSON_ID_BASE = 30_000
const PERSON_IDS_STORAGE_KEY = 'expense-tracker:notif-person-ids'
const CARD_REMINDER_DAYS_BEFORE = 2
const BILL_ACTION_TYPE = 'BILL_DUE'
export const MARK_PAID_ACTION = 'mark-paid'
const BILL_IDS_STORAGE_KEY = 'expense-tracker:notif-bill-ids'
const BILL_REMINDER_HOUR = 9
const LOOKAHEAD_DAYS = 30

let channelReady: Promise<void> | null = null

/**
 * Android 8+ ignores sound/priority set per notification — they live on a
 * channel. Without a high-importance channel, reminders arrive silently in the
 * shade with no heads-up banner, which is why they felt like they "didn't work".
 */
function ensureChannel(): Promise<void> {
  if (!isNative()) return Promise.resolve()
  channelReady ??= LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: 'Reminders & alerts',
    description: 'Bill due dates, budget alerts, people reminders and daily nudges',
    importance: 4,
    visibility: 0,
    vibration: true,
    lights: true,
    lightColor: '#6366f1',
  }).catch((error) => {
    channelReady = null
    console.error('Could not create the notification channel:', error)
  })
  return channelReady
}

/** Call once at startup: creates the channel and asks for permission the first time only. */
export async function initNotifications(): Promise<void> {
  if (!isNative()) return
  await ensureChannel()
  const ASKED_KEY = 'expense-tracker:notif-asked'
  try {
    if (window.localStorage.getItem(ASKED_KEY) === '1') return
    window.localStorage.setItem(ASKED_KEY, '1')
  } catch {
    // Non-fatal — worst case the prompt shows again next launch.
  }
  await ensureNotificationPermission()
}

export function isBudgetPushEnabled(): boolean {
  try {
    return window.localStorage.getItem(BUDGET_PUSH_KEY) !== '0'
  } catch {
    return true
  }
}

export function setBudgetPushEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(BUDGET_PUSH_KEY, enabled ? '1' : '0')
  } catch {
    // Non-fatal.
  }
}

/** Shows a notification right now (a second from now, since the API needs a time). */
export async function notifyNow(title: string, body: string, route = '/'): Promise<boolean> {
  if (!isNative()) return false
  if (!(await ensureNotificationPermission())) return false
  await ensureChannel()

  let hash = 0
  for (const char of title + body) hash = (hash * 31 + char.charCodeAt(0)) % 9_000
  await LocalNotifications.schedule({
    notifications: [
      {
        id: INSTANT_ID_BASE + hash,
        title,
        body,
        schedule: { at: new Date(Date.now() + 800), allowWhileIdle: true },
        extra: { route },
        ...NOTIFICATION_STYLE,
      },
    ],
  })
  return true
}

/** The instant "you're nearing/over budget" push, sent right after an expense is saved. */
export async function pushBudgetAlert(message: string): Promise<void> {
  if (!isBudgetPushEnabled()) return
  await notifyNow('Budget alert', message, '/budgets').catch((error) => {
    console.error('Could not send the budget alert:', error)
  })
}

/** Calls back with the in-app route a tapped notification asks for. Returns an unsubscribe. */
export function onNotificationOpened(handler: (route: string) => void): () => void {
  if (!isNative()) return () => {}

  const listener = LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    if (event.actionId !== 'tap') return
    const route = (event.notification.extra as { route?: unknown } | undefined)?.route
    if (typeof route === 'string' && route.startsWith('/')) handler(route)
  })

  return () => {
    listener.then((handle) => handle.remove())
  }
}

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

/** Asks only when it hasn't been decided yet. Always false on web. */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (!isNative()) return false
  return (await hasNotificationPermission()) || (await requestNotificationPermission())
}

export async function scheduleDailyReminder(hour: number, minute: number): Promise<void> {
  if (!isNative()) return
  await ensureChannel()

  await LocalNotifications.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] })
  await LocalNotifications.schedule({
    notifications: [
      {
        id: DAILY_REMINDER_ID,
        ...NOTIFICATION_STYLE,
        title: 'Log today’s expenses',
        body: 'A minute now beats reconstructing the week from memory later.',
        extra: { route: '/expenses/new' },
        schedule: { on: { hour, minute }, allowWhileIdle: true },
      },
    ],
  })
}

export async function cancelDailyReminder(): Promise<void> {
  if (!isNative()) return
  await ensureChannel()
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
  await ensureChannel()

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
        ...NOTIFICATION_STYLE,
        title: `${rule.label} is due tomorrow`,
        body: `Scheduled for ${rule.nextRunDate} — logged automatically when you next open the app, or tap Mark as paid.`,
        schedule: { at: reminderAt, allowWhileIdle: true },
        actionTypeId: BILL_ACTION_TYPE,
        extra: { ruleId: rule.id, route: '/recurring' },
      })),
    })
  }

  writeBillIds(upcoming.map(({ rule }) => billNotificationId(rule.id)))
}

/**
 * Teaches Android the "Mark as paid" button on bill reminders. Safe to call
 * repeatedly; the platform just replaces the registration.
 */
export async function registerBillActions(): Promise<void> {
  if (!isNative()) return
  await LocalNotifications.registerActionTypes({
    types: [{ id: BILL_ACTION_TYPE, actions: [{ id: MARK_PAID_ACTION, title: 'Mark as paid' }] }],
  })
}

/** Calls back with the rule id whenever the user taps "Mark as paid" on a bill reminder. Returns an unsubscribe. */
export function onBillMarkedPaid(handler: (ruleId: number) => void): () => void {
  if (!isNative()) return () => {}

  const listener = LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    const ruleId = (event.notification.extra as { ruleId?: unknown } | undefined)?.ruleId
    if (event.actionId === MARK_PAID_ACTION && typeof ruleId === 'number') handler(ruleId)
  })

  return () => {
    listener.then((handle) => handle.remove())
  }
}

export interface CardReminder {
  accountId: number
  name: string
  /** Up to a couple of upcoming due dates (yyyy-MM-dd). */
  dueDates: string[]
}

/** Same replace-everything approach as bill reminders: cancel what was scheduled last time, schedule what is true now. */
export async function rescheduleCardReminders(cards: CardReminder[]): Promise<void> {
  if (!isNative()) return
  await ensureChannel()

  const previousIds = readIds(CARD_IDS_STORAGE_KEY)
  if (previousIds.length > 0) {
    await LocalNotifications.cancel({ notifications: previousIds.map((id) => ({ id })) })
  }

  const now = Date.now()
  const notifications = cards.flatMap((card) =>
    card.dueDates.flatMap((dueDate, index) => {
      const reminderAt = addDays(parseISO(dueDate), -CARD_REMINDER_DAYS_BEFORE)
      reminderAt.setHours(BILL_REMINDER_HOUR, 0, 0, 0)
      if (reminderAt.getTime() <= now) return []
      return [
        {
          id: CARD_ID_BASE + card.accountId * 2 + index,
          ...NOTIFICATION_STYLE,
          title: `${card.name} bill is due in ${CARD_REMINDER_DAYS_BEFORE} days`,
          body: `Due ${dueDate}. Open Card bills to see the amount and pay it.`,
          extra: { route: '/cards' },
          schedule: { at: reminderAt, allowWhileIdle: true },
        },
      ]
    }),
  )

  if (notifications.length > 0) await LocalNotifications.schedule({ notifications })
  writeIds(CARD_IDS_STORAGE_KEY, notifications.map((notification) => notification.id))
}

export interface PersonReminder {
  personId: number
  /** yyyy-MM-dd the reminder is for; it fires at 9:00 that morning. */
  date: string
  title: string
  body: string
}

/** Same replace-everything approach as bill reminders: cancel what was scheduled last time, schedule what is true now. */
export async function reschedulePersonReminders(reminders: PersonReminder[]): Promise<void> {
  if (!isNative()) return
  await ensureChannel()

  const previousIds = readIds(PERSON_IDS_STORAGE_KEY)
  if (previousIds.length > 0) {
    await LocalNotifications.cancel({ notifications: previousIds.map((id) => ({ id })) })
  }

  const now = Date.now()
  const notifications = reminders.flatMap((reminder) => {
    const at = parseISO(reminder.date)
    at.setHours(BILL_REMINDER_HOUR, 0, 0, 0)
    if (at.getTime() <= now) return []

    return [
      {
        id: PERSON_ID_BASE + reminder.personId,
        ...NOTIFICATION_STYLE,
        title: reminder.title,
        body: reminder.body,
        extra: { route: `/people/${reminder.personId}` },
        schedule: { at, allowWhileIdle: true },
      },
    ]
  })

  if (notifications.length > 0) await LocalNotifications.schedule({ notifications })
  writeIds(PERSON_IDS_STORAGE_KEY, notifications.map((notification) => notification.id))
}

/** A repeating Sunday-morning summary of money still pending with people. */
export async function scheduleWeeklyLedgerReminder(title: string, body: string): Promise<void> {
  if (!isNative()) return
  await ensureChannel()

  await LocalNotifications.cancel({ notifications: [{ id: WEEKLY_LEDGER_ID }] })
  await LocalNotifications.schedule({
    notifications: [
      {
        id: WEEKLY_LEDGER_ID,
        ...NOTIFICATION_STYLE,
        title,
        body,
        extra: { route: '/people' },
        schedule: { on: { weekday: Weekday.Sunday, hour: 10, minute: 0 }, allowWhileIdle: true },
      },
    ],
  })
}

export async function cancelWeeklyLedgerReminder(): Promise<void> {
  if (!isNative()) return
  await ensureChannel()
  await LocalNotifications.cancel({ notifications: [{ id: WEEKLY_LEDGER_ID }] })
}

export async function cancelBillReminders(): Promise<void> {
  if (!isNative()) return
  await ensureChannel()
  const ids = readBillIds()
  if (ids.length > 0) {
    await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) })
  }
  writeBillIds([])
}

function readIds(key: string): number[] {
  try {
    const raw = window.localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'number') : []
  } catch {
    return []
  }
}

function writeIds(key: string, ids: number[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    // Non-fatal — worst case the next reschedule can't cancel these by id.
  }
}

const readBillIds = () => readIds(BILL_IDS_STORAGE_KEY)
const writeBillIds = (ids: number[]) => writeIds(BILL_IDS_STORAGE_KEY, ids)

/** Nudges toward a fresh export exactly `daysFromNow` after this call — call it right after every successful backup. */
export async function scheduleBackupNudge(daysFromNow: number): Promise<void> {
  if (!isNative()) return
  await ensureChannel()

  const at = addDays(new Date(), daysFromNow)
  at.setHours(10, 0, 0, 0)

  await LocalNotifications.cancel({ notifications: [{ id: BACKUP_NUDGE_ID }] })
  await LocalNotifications.schedule({
    notifications: [
      {
        id: BACKUP_NUDGE_ID,
        ...NOTIFICATION_STYLE,
        title: 'Back up your expenses',
        body: 'Everything here lives only on this phone. Export a backup in case that changes.',
        schedule: { at, allowWhileIdle: true },
      },
    ],
  })
}

const WEEKLY_SPEND_ID = 4

/** One-off Sunday-evening notification (rescheduled with fresh numbers whenever expenses change). */
export async function scheduleWeeklySpendSummary(at: Date, title: string, body: string): Promise<void> {
  if (!isNative()) return
  await ensureChannel()
  await LocalNotifications.cancel({ notifications: [{ id: WEEKLY_SPEND_ID }] })
  if (at.getTime() <= Date.now()) return
  await LocalNotifications.schedule({
    notifications: [
      {
        id: WEEKLY_SPEND_ID,
        title,
        body,
        extra: { route: '/report' },
        schedule: { at, allowWhileIdle: true },
        ...NOTIFICATION_STYLE,
      },
    ],
  })
}

export async function cancelWeeklySpendSummary(): Promise<void> {
  if (!isNative()) return
  await LocalNotifications.cancel({ notifications: [{ id: WEEKLY_SPEND_ID }] })
}
