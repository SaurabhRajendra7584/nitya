import { db } from './db'
import type { Account, Category } from '../types'
import { CATEGORY_COLOR_SWATCHES } from '../lib/categoryPalette'

const DEFAULT_CATEGORIES: Array<Pick<Category, 'name' | 'icon' | 'color'>> = [
  { name: 'Food & Dining', icon: 'UtensilsCrossed', color: CATEGORY_COLOR_SWATCHES[0] },
  { name: 'Transport', icon: 'Car', color: CATEGORY_COLOR_SWATCHES[1] },
  { name: 'Shopping', icon: 'ShoppingBag', color: CATEGORY_COLOR_SWATCHES[2] },
  { name: 'Bills & Utilities', icon: 'Receipt', color: CATEGORY_COLOR_SWATCHES[3] },
  { name: 'Health', icon: 'HeartPulse', color: CATEGORY_COLOR_SWATCHES[4] },
  { name: 'Entertainment', icon: 'Film', color: CATEGORY_COLOR_SWATCHES[5] },
  { name: 'Groceries', icon: 'ShoppingCart', color: CATEGORY_COLOR_SWATCHES[6] },
  { name: 'Travel', icon: 'Plane', color: CATEGORY_COLOR_SWATCHES[7] },
  { name: 'Education', icon: 'GraduationCap', color: CATEGORY_COLOR_SWATCHES[8] },
  { name: 'Home', icon: 'Home', color: CATEGORY_COLOR_SWATCHES[9] },
  { name: 'Gifts & Donations', icon: 'Gift', color: CATEGORY_COLOR_SWATCHES[10] },
  { name: 'Other', icon: 'MoreHorizontal', color: CATEGORY_COLOR_SWATCHES[11] },
]

// Memoized so concurrent callers within the same session (e.g. React
// StrictMode's intentional double-invoke of effects in development) share
// one in-flight seed instead of racing: two overlapping calls could both
// read an empty table before either had written, seeding everything twice.
let seedPromise: Promise<void> | null = null

/** Seeds first-run defaults: the 12 categories, one account, a preferences row. */
export function seedDefaults(): Promise<void> {
  if (!seedPromise) {
    seedPromise = seedOnce()
  }
  return seedPromise
}

async function seedOnce(): Promise<void> {
  await db.transaction('rw', db.categories, async () => {
    const existingCount = await db.categories.count()
    if (existingCount > 0) return

    const now = Date.now()
    const categories: Omit<Category, 'id'>[] = DEFAULT_CATEGORIES.map((category, index) => ({
      ...category,
      isDefault: true,
      sortOrder: index,
      createdAt: now,
    }))

    await db.categories.bulkAdd(categories as Category[])
  })

  // A fresh database never runs version(5)'s upgrade handler, so the starting
  // account and preferences row are created here instead. Both are guarded by
  // a count check, so an existing database is left alone.
  await db.transaction('rw', db.accounts, db.preferences, async () => {
    const now = Date.now()
    let accountId = (await db.accounts.orderBy('sortOrder').first())?.id ?? null

    if (accountId === null) {
      accountId = await db.accounts.add({
        name: 'Cash',
        type: 'cash',
        openingBalanceMinor: 0,
        color: '#10b981',
        isArchived: false,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      } as Account)
    }

    if ((await db.preferences.count()) === 0) {
      await db.preferences.put({
        id: 1,
        displayName: '',
        defaultAccountId: accountId,
        updatedAt: now,
      })
    }
  })
}
