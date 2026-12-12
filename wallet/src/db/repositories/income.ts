import { db } from '../db'
import type { MonthlyIncome } from '../../types'

export function getIncomeForMonth(monthKey: string): Promise<MonthlyIncome | undefined> {
  return db.monthlyIncome.where('monthKey').equals(monthKey).first()
}

// passiveIncomeMinor is deliberately not a parameter here: side income now
// lives in its own dated, sourced ledger (see repositories/passiveIncome.ts),
// so every write through this function leaves the field at 0 rather than
// risk double-counting against that ledger.
export async function setIncomeForMonth(
  monthKey: string,
  amountMinor: number,
  accountId: number | null,
): Promise<void> {
  await db.transaction('rw', db.monthlyIncome, async () => {
    const existing = await db.monthlyIncome.where('monthKey').equals(monthKey).first()

    if (existing) {
      await db.monthlyIncome.update(existing.id, {
        amountMinor,
        accountId,
        updatedAt: Date.now(),
      })
    } else {
      await db.monthlyIncome.add({
        monthKey,
        amountMinor,
        passiveIncomeMinor: 0,
        accountId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      } as MonthlyIncome)
    }
  })
}

/**
 * Adds to (rather than replaces) the month's main-income figure — used by the
 * bank statement importer, which may add several salary-looking credits
 * across a single month, each needing to accumulate rather than overwrite.
 */
export async function addToMonthlyIncome(
  monthKey: string,
  deltaMinor: number,
  accountId: number | null,
): Promise<void> {
  await db.transaction('rw', db.monthlyIncome, async () => {
    const existing = await db.monthlyIncome.where('monthKey').equals(monthKey).first()

    if (existing) {
      await db.monthlyIncome.update(existing.id, {
        amountMinor: existing.amountMinor + deltaMinor,
        accountId: existing.accountId ?? accountId,
        updatedAt: Date.now(),
      })
    } else {
      await db.monthlyIncome.add({
        monthKey,
        amountMinor: deltaMinor,
        passiveIncomeMinor: 0,
        accountId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      } as MonthlyIncome)
    }
  })
}

export async function clearIncomeForMonth(monthKey: string): Promise<void> {
  await db.transaction('rw', db.monthlyIncome, async () => {
    const existing = await db.monthlyIncome.where('monthKey').equals(monthKey).first()

    if (existing) {
      await db.monthlyIncome.delete(existing.id)
    }
  })
}
