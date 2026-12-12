import { useCallback, useEffect, useState } from 'react'
import { Toast } from '../components/ui/Toast'
import { subscribeNotices, type Notice } from '../lib/notice'

/** Renders whatever `showNotice()` raised last; a newer notice replaces an older one. */
export function GlobalNotice() {
  const [notice, setNotice] = useState<Notice | null>(null)
  const dismiss = useCallback(() => setNotice(null), [])

  useEffect(() => subscribeNotices(setNotice), [])

  if (!notice) return null

  return (
    <Toast
      // Keyed so a replacement notice restarts the auto-dismiss timer.
      key={notice.id}
      message={notice.message}
      tone={notice.tone}
      action={notice.action}
      onDismiss={dismiss}
    />
  )
}
