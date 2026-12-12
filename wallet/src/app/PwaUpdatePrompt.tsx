import { useRegisterSW } from 'virtual:pwa-register/react'

export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null

  return (
    <div className="fixed inset-x-4 bottom-24 z-50 flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-hi px-4 py-3 shadow-lg shadow-black/40">
      <p className="text-sm text-muted">Update available</p>
      <div className="flex gap-2">
        <button
          onClick={() => setNeedRefresh(false)}
          className="flex min-h-11 items-center rounded-lg px-3 text-sm text-subtle active:bg-pressed"
        >
          Later
        </button>
        <button
          onClick={() => updateServiceWorker(true)}
          className="flex min-h-11 items-center rounded-lg bg-gradient-to-br from-accent-from to-accent-to px-4 text-sm font-medium text-on-accent"
        >
          Reload
        </button>
      </div>
    </div>
  )
}
