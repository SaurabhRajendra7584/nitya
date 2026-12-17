import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Bell, BellOff } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { ensureNotificationPermission } from '../../../lib/notifications'
import {
  isWeeklyLedgerReminderEnabled,
  resyncLedgerReminders,
  setWeeklyLedgerReminderEnabled,
} from '../lib/ledgerReminders'

/**
 * The "keep reminding me" switch: a Sunday-morning notification summing up who
 * owes whom. Only rendered in the installed Android app, where a notification
 * can actually arrive while the app is closed.
 */
export function WeeklyReminderToggle() {
  const [isEnabled, setIsEnabled] = useState(isWeeklyLedgerReminderEnabled)
  const [permissionDenied, setPermissionDenied] = useState(false)

  if (!Capacitor.isNativePlatform()) return null

  async function handleToggle() {
    if (isEnabled) {
      setWeeklyLedgerReminderEnabled(false)
      setIsEnabled(false)
      await resyncLedgerReminders().catch((error) => console.error('Could not update reminders:', error))
      return
    }

    if (!(await ensureNotificationPermission())) {
      setPermissionDenied(true)
      return
    }

    setPermissionDenied(false)
    setWeeklyLedgerReminderEnabled(true)
    setIsEnabled(true)
    await resyncLedgerReminders().catch((error) => console.error('Could not update reminders:', error))
  }

  return (
    <Card className="space-y-2">
      <div className="flex items-center gap-3">
        {isEnabled ? (
          <Bell size={18} className="shrink-0 text-accent-ink" />
        ) : (
          <BellOff size={18} className="shrink-0 text-faint" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Weekly reminder</p>
          <p className="text-xs text-faint">Every Sunday at 10 AM — who owes you and whom you owe</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isEnabled}
          aria-label="Weekly reminder"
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

      {permissionDenied && (
        <p className="text-xs text-danger">
          Notifications are blocked for this app — enable them in your phone's system settings to turn
          this on.
        </p>
      )}
    </Card>
  )
}
