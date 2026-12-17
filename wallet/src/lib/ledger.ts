import type { PersonEntry } from '../types'

type EntryAmount = Pick<PersonEntry, 'direction' | 'amountMinor'>

/**
 * What one entry does to the running balance with a person: positive means
 * the person owes the user more, negative means the user owes them more.
 */
export function entryEffectMinor(entry: EntryAmount): number {
  return entry.direction === 'gave' ? entry.amountMinor : -entry.amountMinor
}

/** Positive: the person owes the user. Negative: the user owes the person. Zero: all square. */
export function personBalance(entries: EntryAmount[]): number {
  return entries.reduce((sum, entry) => sum + entryEffectMinor(entry), 0)
}
