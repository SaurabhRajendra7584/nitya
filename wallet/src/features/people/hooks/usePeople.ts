import { useLiveQuery } from 'dexie-react-hooks'
import { getPerson, listAllPersonEntries, listEntriesForPerson, listPeople } from '../../../db/repositories/people'
import { ledgerTotals, summarizePeople, type LedgerTotals, type PersonSummary } from '../lib/ledger'
import type { Person, PersonEntry } from '../../../types'

export function usePeopleSummaries(): PersonSummary[] | undefined {
  return useLiveQuery(async () => {
    const [people, entries] = await Promise.all([listPeople(), listAllPersonEntries()])
    return summarizePeople(people, entries)
  }, [])
}

export function usePeopleTotals(): LedgerTotals | undefined {
  const summaries = usePeopleSummaries()
  return summaries && ledgerTotals(summaries)
}

/** Every known person — for suggesting a name while adding an entry. */
export function usePeople(): Person[] | undefined {
  return useLiveQuery(() => listPeople(), [])
}

export interface PersonLedger {
  /** Null once the person is gone (or the id never existed). */
  person: Person | null
  entries: PersonEntry[]
}

/** One person with their entries, newest first. Undefined only while the first read is in flight. */
export function usePersonLedger(personId: number): PersonLedger | undefined {
  return useLiveQuery(async () => {
    const [person, entries] = await Promise.all([getPerson(personId), listEntriesForPerson(personId)])
    return { person: person ?? null, entries }
  }, [personId])
}
