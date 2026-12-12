import { db } from '../db'
import type { Transfer } from '../../types'

export async function listTransfers(): Promise<Transfer[]> {
  const rows = await db.transfers.orderBy('date').toArray()
  return rows.reverse()
}

export function listTransfersForMonth(monthKey: string): Promise<Transfer[]> {
  return db.transfers.where('date').between(`${monthKey}-01`, `${monthKey}-31`, true, true).toArray()
}

export function createTransfer(
  input: Omit<Transfer, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<number> {
  if (input.fromAccountId === input.toAccountId) {
    return Promise.reject(new Error('Pick two different accounts.'))
  }

  const now = Date.now()
  return db.transfers.add({ ...input, createdAt: now, updatedAt: now } as Transfer)
}

/** Deletes and returns the removed row, so the caller can offer an Undo. */
export async function deleteTransfer(id: number): Promise<Transfer | undefined> {
  return db.transaction('rw', db.transfers, async () => {
    const existing = await db.transfers.get(id)
    await db.transfers.delete(id)
    return existing
  })
}

export async function restoreTransfer(transfer: Transfer): Promise<void> {
  await db.transfers.put(transfer)
}
