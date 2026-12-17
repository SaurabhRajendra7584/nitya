import { db } from '../db'
import type { Category, PersonEntry } from '../../types'

export function listCategories(): Promise<Category[]> {
  return db.categories.orderBy('sortOrder').toArray()
}

export function getCategory(id: number): Promise<Category | undefined> {
  return db.categories.get(id)
}

export async function createCategory(input: {
  name: string
  icon: string
  color: string
}): Promise<number> {
  const categories = await db.categories.toArray()
  const nextSortOrder =
    categories.length > 0 ? Math.max(...categories.map((category) => category.sortOrder)) + 1 : 0

  return db.categories.add({
    ...input,
    isDefault: false,
    sortOrder: nextSortOrder,
    createdAt: Date.now(),
  } as Category)
}

export function updateCategory(
  id: number,
  changes: Partial<Pick<Category, 'name' | 'icon' | 'color'>>,
): Promise<number> {
  return db.categories.update(id, changes)
}

export interface DeletedCategory {
  category: Category
  /** Money entries with people that carried this label — unlabelled by the delete, relabelled by an Undo. */
  relabelledEntryIds: number[]
}

// Refuses rather than cascading: every other row that names a category needs
// one to render, so deleting an in-use category would leave broken history,
// dead budgets, or a recurring rule that logs into nothing. The one exception
// is the optional label on money entries with people — it's only a tag, so
// those entries simply lose it. Returns what was removed so the caller can
// offer an Undo.
export async function deleteCategory(id: number): Promise<DeletedCategory | undefined> {
  return db.transaction(
    'rw',
    [db.categories, db.expenses, db.budgets, db.recurringRules, db.personEntries],
    async () => {
      const [expenseCount, budgetCount, ruleCount] = await Promise.all([
        db.expenses.where('categoryId').equals(id).count(),
        db.budgets.where('categoryId').equals(id).count(),
        db.recurringRules.filter((rule) => rule.templateCategoryId === id).count(),
      ])

      const blockers: string[] = []
      if (expenseCount > 0) blockers.push(`${expenseCount} expense(s)`)
      if (budgetCount > 0) blockers.push('a budget')
      if (ruleCount > 0) blockers.push(`${ruleCount} recurring rule(s)`)

      if (blockers.length > 0) {
        throw new Error(`Cannot delete a category still used by ${blockers.join(' and ')}.`)
      }

      const existing = await db.categories.get(id)
      if (!existing) return undefined

      const labelled = await db.personEntries.filter((entry) => entry.categoryId === id).toArray()
      const relabelledEntryIds = labelled.map((entry) => entry.id)
      if (relabelledEntryIds.length > 0) {
        await db.personEntries.bulkPut(labelled.map((entry) => ({ ...entry, categoryId: null })))
      }

      await db.categories.delete(id)
      return { category: existing, relabelledEntryIds }
    },
  )
}

export async function restoreCategory(deleted: DeletedCategory): Promise<void> {
  await db.transaction('rw', db.categories, db.personEntries, async () => {
    await db.categories.put(deleted.category)

    // Only entries still unlabelled are relabelled, so an edit made in the
    // meantime isn't overwritten by the Undo.
    const entries = await db.personEntries.bulkGet(deleted.relabelledEntryIds)
    const toRelabel = entries.filter(
      (entry): entry is PersonEntry => entry !== undefined && entry.categoryId === null,
    )
    if (toRelabel.length > 0) {
      await db.personEntries.bulkPut(toRelabel.map((entry) => ({ ...entry, categoryId: deleted.category.id })))
    }
  })
}
