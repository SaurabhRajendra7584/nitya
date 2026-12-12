import { db } from '../db'
import type { Budget } from '../../types'

export function getOverallBudget(): Promise<Budget | undefined> {
  return db.budgets.where('scope').equals('overall').first()
}

export function getCategoryBudget(categoryId: number): Promise<Budget | undefined> {
  return db.budgets.where('categoryId').equals(categoryId).first()
}

export function listCategoryBudgets(): Promise<Budget[]> {
  return db.budgets.where('scope').equals('category').toArray()
}

export async function setOverallBudget(amountMinor: number): Promise<void> {
  await db.transaction('rw', db.budgets, async () => {
    const existing = await db.budgets.where('scope').equals('overall').first()

    if (existing) {
      await db.budgets.update(existing.id, { amountMinor, updatedAt: Date.now() })
    } else {
      await db.budgets.add({
        scope: 'overall',
        categoryId: null,
        amountMinor,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      } as Budget)
    }
  })
}

export async function setCategoryBudget(categoryId: number, amountMinor: number): Promise<void> {
  await db.transaction('rw', db.budgets, async () => {
    const existing = await db.budgets.where('categoryId').equals(categoryId).first()

    if (existing) {
      await db.budgets.update(existing.id, { amountMinor, updatedAt: Date.now() })
    } else {
      await db.budgets.add({
        scope: 'category',
        categoryId,
        amountMinor,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      } as Budget)
    }
  })
}

export async function clearOverallBudget(): Promise<void> {
  await db.transaction('rw', db.budgets, async () => {
    const existing = await db.budgets.where('scope').equals('overall').first()

    if (existing) {
      await db.budgets.delete(existing.id)
    }
  })
}

export async function clearCategoryBudget(categoryId: number): Promise<void> {
  await db.transaction('rw', db.budgets, async () => {
    const existing = await db.budgets.where('categoryId').equals(categoryId).first()

    if (existing) {
      await db.budgets.delete(existing.id)
    }
  })
}
