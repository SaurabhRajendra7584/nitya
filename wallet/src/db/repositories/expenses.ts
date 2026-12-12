import { db } from '../db'
import type { Expense } from '../../types'

export async function listExpensesForMonth(monthKey: string): Promise<Expense[]> {
  const rows = await db.expenses
    .where('date')
    .between(`${monthKey}-01`, `${monthKey}-31`, true, true)
    .sortBy('date')

  return rows.reverse()
}

export async function listExpensesBetween(startDate: string, endDate: string): Promise<Expense[]> {
  return db.expenses.where('date').between(startDate, endDate, true, true).toArray()
}

export function getExpense(id: number): Promise<Expense | undefined> {
  return db.expenses.get(id)
}

export async function getLatestExpenseDate(): Promise<string | null> {
  const latest = await db.expenses.orderBy('date').last()
  return latest?.date ?? null
}

/**
 * Every expense, newest first, for search/filter — which by nature can't be
 * scoped to one month. Fine at personal scale; if this ever needs paging, the
 * `date` index already supports a bounded `.between()` walk backwards.
 */
export async function listAllExpenses(): Promise<Expense[]> {
  const rows = await db.expenses.orderBy('date').toArray()
  return rows.reverse()
}

export function createExpense(
  input: Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<number> {
  const now = Date.now()
  return db.expenses.add({
    ...input,
    createdAt: now,
    updatedAt: now,
  } as Expense)
}

export function updateExpense(
  id: number,
  changes: Partial<Omit<Expense, 'id' | 'createdAt'>>,
): Promise<number> {
  return db.expenses.update(id, { ...changes, updatedAt: Date.now() })
}

/** Deletes and returns the removed row, so the caller can offer an Undo. */
export async function deleteExpense(id: number): Promise<Expense | undefined> {
  return db.transaction('rw', db.expenses, async () => {
    const existing = await db.expenses.get(id)
    await db.expenses.delete(id)
    return existing
  })
}

/** Puts a deleted row back under its original id — the Undo half of deleteExpense. */
export async function restoreExpense(expense: Expense): Promise<void> {
  await db.expenses.put(expense)
}

/** Re-categorizes every listed expense in one write — the bulk-edit action on the Expenses list. */
export function bulkSetCategory(ids: number[], categoryId: number): Promise<number> {
  return db.expenses.where('id').anyOf(ids).modify({ categoryId, updatedAt: Date.now() })
}
