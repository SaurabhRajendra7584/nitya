import { db } from '../db'
import type { Debt, DebtPayment, DebtType } from '../../types'

export async function listDebts(type?: DebtType): Promise<Debt[]> {
  const rows =
    type === undefined ? await db.debts.toArray() : await db.debts.where('type').equals(type).toArray()

  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
}

export function getDebt(id: number): Promise<Debt | undefined> {
  return db.debts.get(id)
}

export function createDebt(
  input: Omit<Debt, 'id' | 'isSettled' | 'createdAt' | 'updatedAt'>,
): Promise<number> {
  const now = Date.now()
  return db.debts.add({
    ...input,
    isSettled: false,
    createdAt: now,
    updatedAt: now,
  } as Debt)
}

export function updateDebt(
  id: number,
  changes: Partial<Omit<Debt, 'id' | 'createdAt'>>,
): Promise<number> {
  return db.debts.update(id, { ...changes, updatedAt: Date.now() })
}

export interface DeletedDebt {
  debt: Debt
  payments: DebtPayment[]
}

/** Removes the debt and every payment recorded against it, returning both so the caller can offer an Undo. */
export async function deleteDebt(id: number): Promise<DeletedDebt | null> {
  return db.transaction('rw', db.debts, db.debtPayments, async () => {
    const debt = await db.debts.get(id)
    const payments = await db.debtPayments.where('debtId').equals(id).toArray()
    await db.debtPayments.where('debtId').equals(id).delete()
    await db.debts.delete(id)
    return debt ? { debt, payments } : null
  })
}

/** Puts a deleted debt and its payments back under their original ids. */
export async function restoreDebt(deleted: DeletedDebt): Promise<void> {
  await db.transaction('rw', db.debts, db.debtPayments, async () => {
    await db.debts.put(deleted.debt)
    if (deleted.payments.length > 0) await db.debtPayments.bulkPut(deleted.payments)
  })
}

export function listPaymentsForDebt(debtId: number): Promise<DebtPayment[]> {
  return db.debtPayments.where('debtId').equals(debtId).sortBy('date')
}

export async function listAllDebtPayments(): Promise<DebtPayment[]> {
  return db.debtPayments.toArray()
}

/**
 * Records a repayment and, if it brings the outstanding balance to zero or
 * below, marks the debt settled — so settled debts stop surfacing as
 * outstanding without a separate manual step.
 */
export async function addDebtPayment(
  input: Omit<DebtPayment, 'id' | 'createdAt'>,
): Promise<number> {
  return db.transaction('rw', db.debts, db.debtPayments, async () => {
    const id = await db.debtPayments.add({ ...input, createdAt: Date.now() } as DebtPayment)

    const debt = await db.debts.get(input.debtId)
    if (debt) {
      const payments = await db.debtPayments.where('debtId').equals(input.debtId).toArray()
      const paidMinor = payments.reduce((sum, payment) => sum + payment.amountMinor, 0)
      if (paidMinor >= debt.principalMinor && !debt.isSettled) {
        await db.debts.update(debt.id, { isSettled: true, updatedAt: Date.now() })
      }
    }

    return id
  })
}

export function deleteDebtPayment(id: number): Promise<void> {
  return db.debtPayments.delete(id)
}

export function toggleDebtSettled(id: number, isSettled: boolean): Promise<number> {
  return db.debts.update(id, { isSettled, updatedAt: Date.now() })
}
