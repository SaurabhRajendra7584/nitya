import Dexie, { type EntityTable } from 'dexie'

export type AutoBackupReason = 'daily' | 'manual' | 'before-restore'

/** Light row for listing; the (large) JSON lives in `payloads` so the list never loads it. */
export interface AutoBackupMeta {
  id: number
  createdAt: number
  reason: AutoBackupReason
  expenseCount: number
}

export interface AutoBackupPayload {
  id: number
  json: string
}

// A separate database from the app's own: it is never part of an export or a
// restore, so restoring a snapshot can't delete the snapshots themselves.
class AutoBackupDatabase extends Dexie {
  snapshots!: EntityTable<AutoBackupMeta, 'id'>
  payloads!: EntityTable<AutoBackupPayload, 'id'>

  constructor() {
    super('expense-tracker-auto-backups')
    this.version(1).stores({ snapshots: '++id, createdAt', payloads: 'id' })
  }
}

export const autoBackupDb = new AutoBackupDatabase()
