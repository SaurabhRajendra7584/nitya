import { useEffect } from 'react'
import { logNextInstance } from '../../../db/repositories/recurring'
import { todayKey } from '../../../lib/dates'
import { showNotice } from '../../../lib/notice'
import { onBillMarkedPaid, registerBillActions } from '../../../lib/notifications'

/** Handles the "Mark as paid" button on a bill-reminder notification by logging that bill now. */
export function useBillActions(): void {
  useEffect(() => {
    registerBillActions().catch((error) => {
      console.error('Could not register notification actions:', error)
    })

    return onBillMarkedPaid((ruleId) => {
      logNextInstance(ruleId, todayKey())
        .then((date) => {
          if (date) showNotice({ message: 'Bill marked as paid' })
        })
        .catch(() => showNotice({ message: 'Could not mark that bill as paid.', tone: 'warning' }))
    })
  }, [])
}
