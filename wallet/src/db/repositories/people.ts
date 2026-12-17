import { db } from '../db'
import { personBalance } from '../../lib/ledger'
import type { Person, PersonEntry, PersonEntryDirection } from '../../types'

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/

/** Trims and collapses inner whitespace, so "  Ravi   Kumar " and "Ravi Kumar" are the same person. */
export function normalizePersonName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

function nameKey(name: string): string {
  return normalizePersonName(name).toLocaleLowerCase()
}

export async function listPeople(): Promise<Person[]> {
  const people = await db.people.toArray()
  return people.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
}

export function getPerson(id: number): Promise<Person | undefined> {
  return db.people.get(id)
}

export function listAllPersonEntries(): Promise<PersonEntry[]> {
  return db.personEntries.toArray()
}

/** Newest first — the order a statement is read in. */
export async function listEntriesForPerson(personId: number): Promise<PersonEntry[]> {
  const rows = await db.personEntries.where('personId').equals(personId).toArray()
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
}

export async function createPerson(input: { name: string; note?: string }): Promise<number> {
  const name = normalizePersonName(input.name)
  if (!name) throw new Error('Enter a name.')

  return db.transaction('rw', db.people, async () => {
    const existing = await db.people.toArray()
    if (existing.some((person) => nameKey(person.name) === nameKey(name))) {
      throw new Error(`You already have someone called ${name}.`)
    }

    const now = Date.now()
    return db.people.add({
      name,
      note: (input.note ?? '').trim(),
      remindOn: null,
      createdAt: now,
      updatedAt: now,
    })
  })
}

export async function updatePerson(
  id: number,
  changes: { name?: string; note?: string; remindOn?: string | null; upiId?: string },
): Promise<void> {
  await db.transaction('rw', db.people, async () => {
    const patch: Partial<Person> = {}

    if (changes.name !== undefined) {
      const name = normalizePersonName(changes.name)
      if (!name) throw new Error('Enter a name.')

      const everyone = await db.people.toArray()
      if (everyone.some((person) => person.id !== id && nameKey(person.name) === nameKey(name))) {
        throw new Error(`You already have someone called ${name}.`)
      }
      patch.name = name
    }

    if (changes.note !== undefined) patch.note = changes.note.trim()
    if (changes.upiId !== undefined) patch.upiId = changes.upiId.trim()

    if (changes.remindOn !== undefined) {
      if (changes.remindOn !== null && !DATE_KEY.test(changes.remindOn)) {
        throw new Error('Pick a valid reminder date.')
      }
      patch.remindOn = changes.remindOn
    }

    const updated = await db.people.update(id, { ...patch, updatedAt: Date.now() })
    if (updated === 0) throw new Error('That person no longer exists.')
  })
}

export interface DeletedPerson {
  person: Person
  entries: PersonEntry[]
}

/** Removes the person and their whole ledger, returning both so the caller can offer an Undo. */
export async function deletePerson(id: number): Promise<DeletedPerson | null> {
  return db.transaction('rw', db.people, db.personEntries, async () => {
    const person = await db.people.get(id)
    if (!person) return null

    const entries = await db.personEntries.where('personId').equals(id).toArray()
    await db.personEntries.where('personId').equals(id).delete()
    await db.people.delete(id)
    return { person, entries }
  })
}

/**
 * Puts a deleted person and their entries back under the original ids. A
 * category or account that was removed in the meantime is dropped from the
 * entry (they're only labels) instead of leaving a dangling reference.
 */
export async function restorePerson(deleted: DeletedPerson): Promise<void> {
  await db.transaction('rw', [db.people, db.personEntries, db.categories, db.accounts], async () => {
    await db.people.put(deleted.person)

    if (deleted.entries.length > 0) {
      await db.personEntries.bulkPut(await withLiveReferences(deleted.entries))
    }
  })
}

/**
 * Entries only carry a category/account as an optional label, so one that has
 * vanished (deleted in another tab, or since an Undo window opened) is simply
 * dropped. Left dangling, it would make the app's own backups fail validation.
 * Must run inside a transaction that includes the categories and accounts tables.
 */
async function withLiveReferences<T extends { categoryId: number | null; accountId: number | null }>(
  entries: T[],
): Promise<T[]> {
  const [categoryIds, accountIds] = await Promise.all([
    db.categories.toCollection().primaryKeys(),
    db.accounts.toCollection().primaryKeys(),
  ])
  const liveCategories = new Set<number>(categoryIds)
  const liveAccounts = new Set<number>(accountIds)

  return entries.map((entry) => ({
    ...entry,
    categoryId: entry.categoryId !== null && liveCategories.has(entry.categoryId) ? entry.categoryId : null,
    accountId: entry.accountId !== null && liveAccounts.has(entry.accountId) ? entry.accountId : null,
  }))
}

export interface NewPersonEntry {
  /** An existing person… */
  personId?: number
  /** …or a name to find (ignoring case) or, if nobody has it yet, to create. */
  personName?: string
  direction: PersonEntryDirection
  amountMinor: number
  date: string
  note?: string
  categoryId?: number | null
  accountId?: number | null
  /** Sets the person's reminder date when given; an existing one is left alone otherwise. */
  remindOn?: string | null
}

function assertValidEntry(entry: { direction: string; amountMinor: number; date: string }): void {
  if (entry.direction !== 'gave' && entry.direction !== 'got') {
    throw new Error('Choose whether you gave or got the money.')
  }
  if (!Number.isInteger(entry.amountMinor) || entry.amountMinor <= 0) {
    throw new Error('Enter an amount greater than 0.')
  }
  if (!DATE_KEY.test(entry.date)) throw new Error('Pick a valid date.')
}

/**
 * A reminder only makes sense while something is still pending, so once an
 * entry brings the balance with the person to exactly zero their reminder is
 * cleared — otherwise a stale date would resurface the next time they're
 * added to.
 */
async function clearReminderIfSquare(personId: number): Promise<void> {
  const person = await db.people.get(personId)
  if (!person || person.remindOn === null) return

  const entries = await db.personEntries.where('personId').equals(personId).toArray()
  if (personBalance(entries) === 0) {
    await db.people.update(personId, { remindOn: null, updatedAt: Date.now() })
  }
}

async function resolvePersonId(input: NewPersonEntry): Promise<number> {
  if (input.personId !== undefined) {
    if (!(await db.people.get(input.personId))) throw new Error('That person no longer exists.')
    return input.personId
  }

  const name = normalizePersonName(input.personName ?? '')
  if (!name) throw new Error('Enter who this is with.')

  const everyone = await db.people.toArray()
  const match = everyone.find((person) => nameKey(person.name) === nameKey(name))
  if (match) return match.id

  const now = Date.now()
  return db.people.add({ name, note: '', remindOn: null, createdAt: now, updatedAt: now })
}

/**
 * Records one give/get entry. The person is found (or created) in the same
 * transaction, so a failure never leaves an empty person behind.
 */
export async function createPersonEntry(
  input: NewPersonEntry,
): Promise<{ personId: number; entryId: number }> {
  assertValidEntry(input)
  if (input.remindOn != null && !DATE_KEY.test(input.remindOn)) {
    throw new Error('Pick a valid reminder date.')
  }

  return db.transaction('rw', [db.people, db.personEntries, db.categories, db.accounts], async () => {
    const personId = await resolvePersonId(input)
    const now = Date.now()

    if (input.remindOn) {
      await db.people.update(personId, { remindOn: input.remindOn, updatedAt: now })
    }

    const [row] = await withLiveReferences([
      {
        personId,
        direction: input.direction,
        amountMinor: input.amountMinor,
        date: input.date,
        note: (input.note ?? '').trim(),
        categoryId: input.categoryId ?? null,
        accountId: input.accountId ?? null,
        createdAt: now,
        updatedAt: now,
      },
    ])
    const entryId = await db.personEntries.add(row)

    await clearReminderIfSquare(personId)
    return { personId, entryId }
  })
}

export async function updatePersonEntry(
  id: number,
  changes: Partial<Pick<PersonEntry, 'direction' | 'amountMinor' | 'date' | 'note' | 'categoryId' | 'accountId'>>,
): Promise<void> {
  await db.transaction('rw', [db.people, db.personEntries, db.categories, db.accounts], async () => {
    const current = await db.personEntries.get(id)
    if (!current) throw new Error('That entry no longer exists.')

    const next = { ...current, ...changes, note: (changes.note ?? current.note).trim() }
    assertValidEntry(next)

    const [live] = await withLiveReferences([next])
    await db.personEntries.put({ ...live, updatedAt: Date.now() })
    await clearReminderIfSquare(current.personId)
  })
}

/** Returns the removed row so the caller can offer an Undo. */
export async function deletePersonEntry(id: number): Promise<PersonEntry | undefined> {
  return db.transaction('rw', db.personEntries, async () => {
    const existing = await db.personEntries.get(id)
    await db.personEntries.delete(id)
    return existing
  })
}

export async function restorePersonEntry(entry: PersonEntry): Promise<void> {
  await db.transaction('rw', [db.people, db.personEntries, db.categories, db.accounts], async () => {
    if (!(await db.people.get(entry.personId))) throw new Error('That person was removed.')
    const [live] = await withLiveReferences([entry])
    await db.personEntries.put(live)
  })
}
