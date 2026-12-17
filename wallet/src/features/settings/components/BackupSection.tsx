import { useRef, useState } from 'react'
import { formatDistanceToNow, parseISO } from 'date-fns'
import { AlertTriangle, Check, Download, FileSpreadsheet, Upload, X } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { dumpDatabase, restoreDatabase } from '../../../db/repositories/backup'
import {
  backupFilename,
  buildBackup,
  readLastBackupAt,
  toExpensesCsv,
  validateBackup,
  writeLastBackupAt,
} from '../lib/backup'
import { saveFile, shareSavedFile } from '../../../lib/saveFile'
import { scheduleBackupNudge } from '../../../lib/notifications'

const BACKUP_NUDGE_DAYS = 30

function describeSnapshotCounts(counts: Record<string, number>): string {
  return [
    `${counts.expenses} expenses`,
    `${counts.categories} categories`,
    `${counts.monthlyIncome} income months`,
    `${counts.budgets} budgets`,
    `${counts.recurringRules} recurring rules`,
  ].join(' · ')
}

export function BackupSection() {
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [lastBackupAt, setLastBackupAt] = useState(readLastBackupAt)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [savedUri, setSavedUri] = useState<{ uri: string; name: string } | null>(null)

  function reset() {
    setError(null)
    setNotice(null)
    setSavedUri(null)
  }

  async function handleExportJson() {
    reset()
    setIsBusy(true)
    try {
      const snapshot = await dumpDatabase()
      const filename = backupFilename('json')
      const saved = await saveFile(filename, JSON.stringify(buildBackup(snapshot), null, 2), 'application/json')
      writeLastBackupAt()
      setLastBackupAt(readLastBackupAt())
      if (saved.uri && !saved.viaShareOnly) setSavedUri({ uri: saved.uri, name: filename })
      setNotice(
        saved.viaShareOnly
          ? 'Choose where to keep the backup (Drive, Files, WhatsApp…). Keep a copy off this phone.'
          : `Backup saved to ${saved.location}. Keep a copy somewhere off this device.`,
      )
      scheduleBackupNudge(BACKUP_NUDGE_DAYS).catch((error) => {
        console.error('Could not schedule the backup nudge:', error)
      })
    } catch {
      setError('Could not build the backup file. Try again.')
    } finally {
      setIsBusy(false)
    }
  }

  async function handleExportCsv() {
    reset()
    setIsBusy(true)
    try {
      const { expenses, categories, accounts } = await dumpDatabase()
      const csvName = backupFilename('csv')
      const saved = await saveFile(csvName, toExpensesCsv(expenses, categories, accounts), 'text/csv')
      if (saved.uri && !saved.viaShareOnly) setSavedUri({ uri: saved.uri, name: csvName })
      // Deliberately doesn't count as a backup: a CSV of expenses can't
      // restore categories, income, budgets or recurring rules.
      setNotice(`Exported ${expenses.length} expenses as CSV${saved.viaShareOnly ? '.' : ` to ${saved.location}.`}`)
    } catch {
      setError('Could not build the CSV file. Try again.')
    } finally {
      setIsBusy(false)
    }
  }

  async function handleFileChosen(file: File) {
    reset()
    setIsBusy(true)
    try {
      let parsed: unknown
      try {
        parsed = JSON.parse(await file.text())
      } catch {
        setError("That file isn't valid JSON, so nothing was changed.")
        return
      }

      const result = validateBackup(parsed)
      if (!result.ok) {
        setError(`${result.reason} Nothing was changed.`)
        return
      }

      const counts = {
        categories: result.snapshot.categories.length,
        expenses: result.snapshot.expenses.length,
        monthlyIncome: result.snapshot.monthlyIncome.length,
        budgets: result.snapshot.budgets.length,
        recurringRules: result.snapshot.recurringRules.length,
      }

      const confirmed = window.confirm(
        `Replace everything in the app with this backup?\n\n${describeSnapshotCounts(counts)}\n\nAll data currently on this device will be deleted first. This can't be undone.`,
      )
      if (!confirmed) return

      await restoreDatabase(result.snapshot)
      setNotice(`Restored ${counts.expenses} expenses from the backup.`)
    } catch {
      setError('Could not restore that backup. Your existing data was left untouched.')
    } finally {
      setIsBusy(false)
    }
  }

  const lastBackupLabel = lastBackupAt
    ? `Last backup ${formatDistanceToNow(parseISO(lastBackupAt), { addSuffix: true })}`
    : 'No backup exported yet'

  return (
    <Card className="space-y-3">
      <h2 className="text-sm font-medium">Backup &amp; restore</h2>

      <p className="text-xs text-subtle">
        Everything lives on this device only — no account, no cloud copy. If you lose the phone or
        clear the browser&apos;s data, a backup file is the only way back.
      </p>

      <p
        className={
          lastBackupAt
            ? 'flex items-center gap-1.5 text-xs text-faint'
            : 'flex items-center gap-1.5 text-xs text-warn'
        }
      >
        {lastBackupAt ? <Check size={13} /> : <AlertTriangle size={13} />}
        {lastBackupLabel}
      </p>

      <div className="space-y-2">
        <button
          type="button"
          onClick={handleExportJson}
          disabled={isBusy}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          <Download size={16} strokeWidth={2.5} />
          Export full backup (JSON)
        </button>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={isBusy}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium text-muted active:bg-pressed disabled:opacity-60"
        >
          <FileSpreadsheet size={16} />
          Export expenses (CSV)
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isBusy}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-danger/30 bg-danger/10 text-sm font-medium text-danger transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          <Upload size={16} />
          Restore from backup
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            // Cleared so picking the same file twice still fires a change.
            event.target.value = ''
            if (file) handleFileChosen(file)
          }}
        />
      </div>

      {error && (
        <p className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs text-danger">
          <X size={14} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}

      {notice && (
        <p className="flex items-start gap-2 rounded-xl border border-safe/30 bg-safe/10 px-3 py-2.5 text-xs text-safe">
          <Check size={14} className="mt-0.5 shrink-0" />
          {notice}
        </p>
      )}

      {savedUri && (
        <button
          type="button"
          onClick={() => shareSavedFile(savedUri.uri, savedUri.name).catch(() => setError('Could not open the share sheet.'))}
          className="w-full rounded-xl bg-elevated py-2.5 text-sm font-medium text-content active:bg-pressed"
        >
          Share this file (Drive, WhatsApp, Gmail…)
        </button>
      )}
    </Card>
  )
}
