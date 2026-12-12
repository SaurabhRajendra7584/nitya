import { db } from '../db'
import type { Preferences } from '../../types'

const PREFERENCES_ID = 1

export async function getPreferences(): Promise<Preferences> {
  const stored = await db.preferences.get(PREFERENCES_ID)
  if (stored) return stored

  // A database that predates this table (or a restore from an older backup)
  // still needs something to read.
  return {
    id: PREFERENCES_ID,
    displayName: '',
    defaultAccountId: null,
    updatedAt: 0,
  }
}

export async function savePreferences(
  changes: Partial<Omit<Preferences, 'id'>>,
): Promise<void> {
  await db.transaction('rw', db.preferences, async () => {
    const current = await getPreferences()
    await db.preferences.put({ ...current, ...changes, updatedAt: Date.now() })
  })
}
