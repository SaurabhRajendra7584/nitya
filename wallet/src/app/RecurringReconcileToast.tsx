import { useEffect } from 'react'
import { Repeat, X } from 'lucide-react'
import type { ReconcileSummary } from '../features/recurring/lib/reconcile'

const AUTO_DISMISS_MS = 7000

export function RecurringReconcileToast({
  summary,
  onDismiss,
}: {
  summary: ReconcileSummary
  onDismiss: () => void
}) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [onDismiss])

  const labels = summary.rules.map((rule) => rule.label).join(', ')
  const noun = summary.totalLogged === 1 ? 'recurring expense' : 'recurring expenses'

  return (
    <div
      role="status"
      className="animate-drop-in fixed inset-x-4 top-4 z-50 mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-line bg-surface-hi px-4 py-3 shadow-lg shadow-black/40"
      style={{ marginTop: 'env(safe-area-inset-top)' }}
    >
      <Repeat size={16} className="mt-0.5 shrink-0 text-accent-ink" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          {summary.totalLogged} {noun} auto-logged
        </p>
        <p className="truncate text-xs text-subtle">{labels}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="-my-1 -mr-1.5 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-subtle active:bg-pressed"
      >
        <X size={16} />
      </button>
    </div>
  )
}
