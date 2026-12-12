import { db } from '../db'
import { monthKeyOf } from '../../lib/dates'
import type { PassiveIncomeEntry } from '../../types'

export async function listPassiveIncomeForMonth(monthKey: string): Promise<PassiveIncomeEntry[]> {
  const rows = await db.passiveIncome
    .where('date')
    .between(`${monthKey}-01`, `${monthKey}-31`, true, true)
    .sortBy('date')

  return rows.reverse()
}

export async function listAllPassiveIncome(): Promise<PassiveIncomeEntry[]> {
  const rows = await db.passiveIncome.orderBy('date').toArray()
  return rows.reverse()
}

export function listPassiveIncomeBetween(startDate: string, endDate: string): Promise<PassiveIncomeEntry[]> {
  return db.passiveIncome.where('date').between(startDate, endDate, true, true).toArray()
}

export function getPassiveIncomeEntry(id: number): Promise<PassiveIncomeEntry | undefined> {
  return db.passiveIncome.get(id)
}

export function createPassiveIncomeEntry(
  input: Omit<PassiveIncomeEntry, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<number> {
  const now = Date.now()
  return db.passiveIncome.add({
    ...input,
    createdAt: now,
    updatedAt: now,
  } as PassiveIncomeEntry)
}

export function updatePassiveIncomeEntry(
  id: number,
  changes: Partial<Omit<PassiveIncomeEntry, 'id' | 'createdAt'>>,
): Promise<number> {
  return db.passiveIncome.update(id, { ...changes, updatedAt: Date.now() })
}

export function deletePassiveIncomeEntry(id: number): Promise<void> {
  return db.passiveIncome.delete(id)
}

/** Total passive income for a month — what the dashboard shows next to the main figure. */
export async function sumPassiveIncomeForMonth(monthKey: string): Promise<number> {
  const rows = await listPassiveIncomeForMonth(monthKey)
  return rows.reduce((sum, row) => sum + row.amountMinor, 0)
}

/** Passive income grouped by month, for trend/reporting views. */
export async function sumPassiveIncomeByMonth(): Promise<Map<string, number>> {
  const rows = await db.passiveIncome.toArray()
  const totals = new Map<string, number>()

  for (const row of rows) {
    const key = monthKeyOf(row.date)
    totals.set(key, (totals.get(key) ?? 0) + row.amountMinor)
  }

  return totals
}
