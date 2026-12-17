import { autoBackupDb, type AutoBackupMeta, type AutoBackupReason } from '../../../db/autoBackupDb'
import { db } from '../../../db/db'
import { dumpDatabase, restoreDatabase } from '../../../db/repositories/backup'
import { buildBackup, validateBackup } from './backup'

const ENABLED_KEY = 'expense-tracker:auto-backup'
const KEEP_COUNT = 8

export function isAutoBackupEnabled(): boolean {
  try {
    return window.localStorage.getItem(ENABLED_KEY) !== '0'
  } catch {
    return true
  }
}

export function setAutoBackupEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ENABLED_KEY, enabled ? '1' : '0')
  } catch {
    // Non-fatal: the choice just won't persist.
  }
}

function localDateKey(timestamp: number): string {
  const date = new Date(timestamp)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Photos are left out: they're the bulk of a backup's size, and a safety copy
 * is for undoing mistakes in the numbers. Restoring one keeps the photos that
 * are already on the device.
 */
export async function takeSnapshot(reason: AutoBackupReason): Promise<number> {
  const snapshot = await dumpDatabase({ includeReceipts: false })
  const json = JSON.stringify(buildBackup(snapshot))

  const id = await autoBackupDb.transaction('rw', autoBackupDb.snapshots, autoBackupDb.payloads, async () => {
    const newId = (await autoBackupDb.snapshots.add({
      createdAt: Date.now(),
      reason,
      expenseCount: snapshot.expenses.length,
    } as AutoBackupMeta)) as number
    await autoBackupDb.payloads.add({ id: newId, json })

    const all = await autoBackupDb.snapshots.orderBy('createdAt').toArray()
    const surplus = all.slice(0, Math.max(0, all.length - KEEP_COUNT)).map((row) => row.id)
    if (surplus.length > 0) {
      await autoBackupDb.snapshots.bulkDelete(surplus)
      await autoBackupDb.payloads.bulkDelete(surplus)
    }
    return newId
  })

  return id
}

/** At most one automatic copy per calendar day, and none for an empty database. */
export async function runAutoBackupIfDue(): Promise<void> {
  if (!isAutoBackupEnabled()) return
  if ((await db.expenses.count()) === 0) return

  const latest = await autoBackupDb.snapshots.orderBy('createdAt').last()
  if (latest && localDateKey(latest.createdAt) === localDateKey(Date.now())) return

  await takeSnapshot('daily')
}

export function listSnapshots(): Promise<AutoBackupMeta[]> {
  return autoBackupDb.snapshots.orderBy('createdAt').reverse().toArray()
}

export type SnapshotRestoreResult = { ok: true } | { ok: false; reason: string }

export async function restoreSnapshot(id: number): Promise<SnapshotRestoreResult> {
  const payload = await autoBackupDb.payloads.get(id)
  if (!payload) return { ok: false, reason: 'That safety copy is gone.' }

  let parsed: unknown
  try {
    parsed = JSON.parse(payload.json)
  } catch {
    return { ok: false, reason: 'That safety copy is unreadable.' }
  }

  const validation = validateBackup(parsed)
  if (!validation.ok) return { ok: false, reason: validation.reason }

  // The current state becomes a snapshot too, so a restore can itself be undone.
  await takeSnapshot('before-restore')
  await restoreDatabase(validation.snapshot, { keepReceipts: true })
  return { ok: true }
}
