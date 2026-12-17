import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Card } from '../../../components/ui/Card'
import { showNotice } from '../../../lib/notice'
import {
  isAutoBackupEnabled,
  listSnapshots,
  restoreSnapshot,
  setAutoBackupEnabled,
  takeSnapshot,
} from '../lib/autoBackup'

const REASON_LABEL = { daily: 'Daily', manual: 'Manual', 'before-restore': 'Before a restore' } as const

function formatWhen(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function AutoBackupSection() {
  const snapshots = useLiveQuery(() => listSnapshots(), [])
  const [enabled, setEnabled] = useState(isAutoBackupEnabled)
  const [busyId, setBusyId] = useState<number | 'now' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleBackupNow() {
    setBusyId('now')
    setError(null)
    try {
      await takeSnapshot('manual')
      showNotice({ message: 'Safety copy saved on this device' })
    } catch {
      setError('Could not save a safety copy. Try again.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleRestore(id: number, when: string) {
    const confirmed = window.confirm(
      `Replace everything in the app with the copy from ${when}? The current data is saved as a safety copy first, so you can come back to it.`,
    )
    if (!confirmed) return

    setBusyId(id)
    setError(null)
    try {
      const result = await restoreSnapshot(id)
      if (result.ok) showNotice({ message: `Restored the copy from ${when}` })
      else setError(result.reason)
    } catch {
      setError('Could not restore that copy. Nothing was changed.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-sm font-medium">Automatic safety copies</h2>
        <p className="mt-1 text-xs text-subtle">
          A copy of your data is saved on this phone once a day (the last 8 are kept) so a bad
          import or an accidental delete can be undone. It does not survive uninstalling the app or
          losing the phone, so keep exporting a backup too.
        </p>
      </div>

      <label className="flex min-h-11 items-center gap-2 text-sm text-muted">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => {
            setEnabled(event.target.checked)
            setAutoBackupEnabled(event.target.checked)
          }}
          className="h-4 w-4 rounded border-line accent-current"
        />
        Save a copy automatically every day
      </label>

      <button
        type="button"
        onClick={handleBackupNow}
        disabled={busyId !== null}
        className="min-h-11 w-full rounded-xl border border-line text-sm font-medium text-muted active:bg-pressed disabled:opacity-50"
      >
        {busyId === 'now' ? 'Saving…' : 'Save a copy now'}
      </button>

      {snapshots && snapshots.length > 0 && (
        <ul className="divide-y divide-line-soft rounded-xl border border-line-soft">
          {snapshots.map((snapshot) => {
            const when = formatWhen(snapshot.createdAt)
            return (
              <li key={snapshot.id} className="flex items-center gap-2 px-3 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{when}</p>
                  <p className="text-xs text-faint">
                    {REASON_LABEL[snapshot.reason]} · {snapshot.expenseCount} expense
                    {snapshot.expenseCount === 1 ? '' : 's'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRestore(snapshot.id, when)}
                  disabled={busyId !== null}
                  className="min-h-11 shrink-0 rounded-lg px-3 text-xs font-semibold text-accent-ink active:bg-pressed disabled:opacity-50"
                >
                  {busyId === snapshot.id ? 'Restoring…' : 'Restore'}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {error && <p className="text-xs text-danger">{error}</p>}
    </Card>
  )
}
