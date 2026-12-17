import { db } from '../db'
import type { Receipt } from '../../types'

export const MAX_RECEIPTS_PER_EXPENSE = 3

export function listReceiptsForExpense(expenseId: number): Promise<Receipt[]> {
  return db.receipts.where('expenseId').equals(expenseId).sortBy('createdAt')
}

/** Applies an edit session's changes in one go: drop the removed photos, store the new ones. */
export async function saveReceiptChanges(
  expenseId: number,
  removedIds: number[],
  addedDataUrls: string[],
): Promise<void> {
  if (removedIds.length === 0 && addedDataUrls.length === 0) return

  await db.transaction('rw', db.receipts, async () => {
    if (removedIds.length > 0) await db.receipts.bulkDelete(removedIds)
    const now = Date.now()
    if (addedDataUrls.length > 0) {
      await db.receipts.bulkAdd(
        addedDataUrls.map((dataUrl, index) => ({ expenseId, dataUrl, createdAt: now + index }) as Receipt),
      )
    }
  })
}

/**
 * Deleting an expense deliberately leaves its photos in place so Undo can bring
 * them back with it; this sweeps up the ones whose expense never returned.
 */
export async function pruneOrphanReceipts(): Promise<void> {
  const expenseIds = new Set(await db.expenses.toCollection().primaryKeys())
  await db.receipts.filter((receipt) => !expenseIds.has(receipt.expenseId)).delete()
}
