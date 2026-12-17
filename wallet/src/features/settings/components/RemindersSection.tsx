import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Bell, BellOff } from 'lucide-react'
import { isWeeklySummaryEnabled, setWeeklySummaryEnabled, syncWeeklySpendSummary } from '../../reports/lib/weeklySummary'
import { Card } from '../../../components/ui/Card'
import {
  cancelDailyReminder,
  hasNotificationPermission,
  isBudgetPushEnabled,
  notifyNow,
  setBudgetPushEnabled,
  requestNotificationPermission,
  scheduleDailyReminder,
} from '../../../lib/notifications'

const ENABLED_KEY = 'expense-tracker:daily-reminder-enabled'
const TIME_KEY = 'expense-tracker:daily-reminder-time'
const DEFAULT_TIME = '20:00'

function readTime(): string {
  try {
    return window.localStorage.getItem(TIME_KEY) ?? DEFAULT_TIME
  } catch {
    return DEFAULT_TIME
  }
}

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(ENABLED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Only rendered inside the installed Android app — a browser tab can't
 * deliver a notification once it's closed, so this would just be a control
 * for a feature that silently does nothing on the web build.
 */
export function RemindersSection() {
  const [isEnabled, setIsEnabled] = useState(readEnabled)
  const [time, setTime] = useState(readTime)
  const [permissionDenied, setPermissionDenied] = useState(false)
  const [budgetPush, setBudgetPush] = useState(isBudgetPushEnabled)
  const [weekly, setWeekly] = useState(isWeeklySummaryEnabled)

  async function toggleWeekly() {
    if (!weekly && !((await hasNotificationPermission()) || (await requestNotificationPermission()))) {
      setPermissionDenied(true)
      return
    }
    setWeeklySummaryEnabled(!weekly)
    setWeekly(!weekly)
    await syncWeeklySpendSummary().catch((error) => console.error(error))
  }
  const [testState, setTestState] = useState<'idle' | 'sent' | 'blocked'>('idle')

  async function sendTest() {
    const sent = await notifyNow('MyWallet is set up', 'Reminders and budget alerts will show up like this.', '/account')
    setTestState(sent ? 'sent' : 'blocked')
  }

  function toggleBudgetPush() {
    setBudgetPush((current) => {
      setBudgetPushEnabled(!current)
      return !current
    })
  }

  // Re-applies the schedule whenever the chosen time changes while already
  // on; also fires once more on the isEnabled flip itself, redundantly but
  // harmlessly re-sending the same schedule handleToggle already applied
  // (idempotent — LocalNotifications cancels-then-reschedules the same id).
  useEffect(() => {
    if (isEnabled) {
      const [hour, minute] = time.split(':').map(Number)
      scheduleDailyReminder(hour, minute).catch((error) => {
        console.error('Could not schedule daily reminder:', error)
      })
    }
  }, [isEnabled, time])

  async function handleToggle() {
    if (isEnabled) {
      await cancelDailyReminder()
      setIsEnabled(false)
      window.localStorage.setItem(ENABLED_KEY, '0')
      return
    }

    const granted = (await hasNotificationPermission()) || (await requestNotificationPermission())
    if (!granted) {
      setPermissionDenied(true)
      return
    }

    setPermissionDenied(false)
    const [hour, minute] = time.split(':').map(Number)
    await scheduleDailyReminder(hour, minute)
    setIsEnabled(true)
    window.localStorage.setItem(ENABLED_KEY, '1')
  }

  if (!Capacitor.isNativePlatform()) return null

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        {isEnabled ? (
          <Bell size={18} className="text-accent-ink" />
        ) : (
          <BellOff size={18} className="text-faint" />
        )}
        <h2 className="text-sm font-medium">Reminders</h2>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm">Daily expense reminder</p>
          <p className="text-xs text-faint">A nudge to log the day's spending</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isEnabled}
          onClick={handleToggle}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
            isEnabled ? 'bg-accent-to' : 'bg-line'
          }`}
        >
          <span
            className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
              isEnabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm">Instant budget alerts</p>
          <p className="text-xs text-faint">A phone notification the moment you near or pass a budget</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={budgetPush}
          aria-label="Instant budget alerts"
          onClick={toggleBudgetPush}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
            budgetPush ? 'bg-accent-to' : 'bg-line'
          }`}
        >
          <span
            className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
              budgetPush ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm">Weekly spending summary</p>
          <p className="text-xs text-faint">Sunday 7 PM: what you spent and where</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={weekly}
          aria-label="Weekly spending summary"
          onClick={toggleWeekly}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${weekly ? 'bg-accent-to' : 'bg-line'}`}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${weekly ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
      </div>

      <button
        type="button"
        onClick={sendTest}
        className="w-full rounded-xl bg-elevated py-2.5 text-sm font-medium text-content active:bg-pressed"
      >
        Send a test notification
      </button>
      {testState === 'blocked' && (
        <p className="text-xs text-danger">
          Couldn't send it — allow notifications for MyWallet in your phone's system settings.
        </p>
      )}
      {testState === 'sent' && <p className="text-xs text-safe">Sent — check your notification shade.</p>}

      {isEnabled && (
        <input
          type="time"
          value={time}
          onChange={(event) => {
            setTime(event.target.value)
            window.localStorage.setItem(TIME_KEY, event.target.value)
          }}
          className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content focus:border-accent-to/50 focus:outline-none"
        />
      )}

      {permissionDenied && (
        <p className="text-xs text-danger">
          Notifications are blocked for this app — enable them in your phone's system settings to
          turn this on.
        </p>
      )}

      <p className="text-xs text-faint">
        Recurring bills also get a reminder the day before they're due, and backups get a nudge 30
        days after your last export — both automatic, nothing to switch on here.
      </p>
    </Card>
  )
}
