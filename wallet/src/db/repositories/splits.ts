import { db } from '../db'
import type { Debt, Expense } from '../../types'

export interface SplitPerson {
  name: string
  shareMinor: number
}

export interface SplitResult {
  expenseId: number
  debtIds: number[]
}

/**
 * Records a bill the user paid for others too: the expense is only the user's
 * own share, and each other person's share becomes a "lent" record. Together
 * they take exactly the bill's total out of the paying account, so balances
 * stay true without the spending total being inflated by money owed back.
 */
export async function createSplitExpense(
  input: Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>,
  people: SplitPerson[],
): Promise<SplitResult> {
  const now = Date.now()
  const label = input.notes.trim() || 'Split bill'

  return db.transaction('rw', db.expenses, db.debts, async () => {
    const expenseId = await db.expenses.add({ ...input, createdAt: now, updatedAt: now } as Expense)
    const debtIds: number[] = []

    for (const person of people) {
      const debtId = await db.debts.add({
        type: 'lent',
        counterparty: person.name,
        principalMinor: person.shareMinor,
        date: input.date,
        dueDate: null,
        accountId: input.accountId,
        notes: `Split: ${label}`,
        isSettled: false,
        createdAt: now,
        updatedAt: now,
      } as Debt)
      debtIds.push(debtId as number)
    }

    return { expenseId, debtIds }
  })
}

/** The Undo half of createSplitExpense: removes the expense and the records it created. */
export async function removeSplitExpense(result: SplitResult): Promise<void> {
  await db.transaction('rw', db.expenses, db.debts, db.debtPayments, async () => {
    await db.expenses.delete(result.expenseId)
    await db.debtPayments.where('debtId').anyOf(result.debtIds).delete()
    await db.debts.bulkDelete(result.debtIds)
  })
}
