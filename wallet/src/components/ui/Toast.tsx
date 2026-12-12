import { useEffect } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import clsx from 'clsx'

const AUTO_DISMISS_MS = 2500
// Long enough to read the message and reach the button, short enough that a
// stale "Undo" isn't left hanging around.
const ACTION_DISMISS_MS = 5000

export type ToastTone = 'success' | 'warning'

export interface ToastAction {
  label: string
  run: () => void
}

/** A brief, auto-dismissing confirmation — "Coffee added", "Backup restored" — optionally with one action such as Undo. */
export function Toast({
  message,
  onDismiss,
  tone = 'success',
  action,
}: {
  message: string
  onDismiss: () => void
  tone?: ToastTone
  action?: ToastAction
}) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, action ? ACTION_DISMISS_MS : AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [onDismiss, action])

  return (
    <div
      role="status"
      className={clsx(
        'animate-drop-in fixed inset-x-4 top-4 z-[60] mx-auto flex max-w-md items-center gap-2 rounded-2xl border bg-surface-hi px-4 py-3 text-sm shadow-lg shadow-black/40',
        tone === 'warning' ? 'border-warn/40' : 'border-safe/30',
      )}
      style={{ marginTop: 'env(safe-area-inset-top)' }}
    >
      {tone === 'warning' ? (
        <AlertTriangle size={16} className="shrink-0 text-warn" />
      ) : (
        <Check size={16} className="shrink-0 text-safe" />
      )}
      <span className="min-w-0 flex-1 truncate">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.run()
            onDismiss()
          }}
          className="-my-2 -mr-2 min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-accent-ink active:bg-pressed"
        >
          {action.label}
        </button>
      )}
    </div>
  )
}
