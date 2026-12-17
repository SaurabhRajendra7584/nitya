import { differenceInCalendarDays, parseISO } from 'date-fns'
import { formatMinor } from '../../../lib/currency'
import type { Person, PersonEntry } from '../../../types'

export interface PersonSummary {
  person: Person
  /** Positive: the person owes the user. Negative: the user owes the person. Zero: settled. */
  balanceMinor: number
  gaveMinor: number
  gotMinor: number
  entryCount: number
  /** Date of the most recent entry, if there is one. */
  lastDate: string | null
}

export function summarizePeople(people: Person[], entries: PersonEntry[]): PersonSummary[] {
  const byPerson = new Map<number, PersonEntry[]>()
  for (const entry of entries) {
    const list = byPerson.get(entry.personId)
    if (list) list.push(entry)
    else byPerson.set(entry.personId, [entry])
  }

  const summaries = people.map((person): PersonSummary => {
    let gaveMinor = 0
    let gotMinor = 0
    let lastDate: string | null = null
    const mine = byPerson.get(person.id) ?? []

    for (const entry of mine) {
      if (entry.direction === 'gave') gaveMinor += entry.amountMinor
      else gotMinor += entry.amountMinor
      if (lastDate === null || entry.date > lastDate) lastDate = entry.date
    }

    return {
      person,
      balanceMinor: gaveMinor - gotMinor,
      gaveMinor,
      gotMinor,
      entryCount: mine.length,
      lastDate,
    }
  })

  // Anything still pending first (biggest amount on top), then the settled
  // ones alphabetically.
  return summaries.sort((a, b) => {
    const aPending = a.balanceMinor !== 0
    const bPending = b.balanceMinor !== 0
    if (aPending !== bPending) return aPending ? -1 : 1
    if (aPending) {
      return (
        Math.abs(b.balanceMinor) - Math.abs(a.balanceMinor) ||
        a.person.name.localeCompare(b.person.name)
      )
    }
    return a.person.name.localeCompare(b.person.name)
  })
}

export interface LedgerTotals {
  /** Sum of what people still owe the user. */
  owedToUserMinor: number
  /** Sum of what the user still owes people. */
  userOwesMinor: number
  owedByCount: number
  owedToCount: number
}

export function ledgerTotals(summaries: PersonSummary[]): LedgerTotals {
  const totals: LedgerTotals = { owedToUserMinor: 0, userOwesMinor: 0, owedByCount: 0, owedToCount: 0 }

  for (const { balanceMinor } of summaries) {
    if (balanceMinor > 0) {
      totals.owedToUserMinor += balanceMinor
      totals.owedByCount += 1
    } else if (balanceMinor < 0) {
      totals.userOwesMinor += -balanceMinor
      totals.owedToCount += 1
    }
  }

  return totals
}

/** "Ravi owes you" / "You owe Ravi" / "All settled with Ravi" — the sentence a balance reads as. */
export function balanceHeadline(balanceMinor: number, name: string): string {
  if (balanceMinor > 0) return `${name} owes you`
  if (balanceMinor < 0) return `You owe ${name}`
  return `All settled with ${name}`
}

/**
 * Days from today to a reminder date: 0 is today, negative means the date has
 * passed. Null when there is no reminder, or nothing pending to be reminded
 * about.
 */
export function reminderDaysLeft(
  remindOn: string | null,
  balanceMinor: number,
  today: string,
): number | null {
  if (remindOn === null || balanceMinor === 0) return null
  return differenceInCalendarDays(parseISO(remindOn), parseISO(today))
}

export function reminderLabel(daysLeft: number): string {
  if (daysLeft < 0) return `Reminder date passed ${-daysLeft} day${daysLeft === -1 ? '' : 's'} ago`
  if (daysLeft === 0) return 'Reminder is today'
  if (daysLeft === 1) return 'Reminder is tomorrow'
  return `Reminder in ${daysLeft} days`
}

/** Compact form of reminderLabel, for list rows where the long one would be cut off. */
export function reminderShortLabel(daysLeft: number): string {
  if (daysLeft < 0) return `Reminder was ${-daysLeft}d ago`
  if (daysLeft === 0) return 'Reminder today'
  if (daysLeft === 1) return 'Reminder tomorrow'
  return `Reminder in ${daysLeft}d`
}

/** The notification text for one person's reminder. */
export function reminderMessage(summary: PersonSummary): { title: string; body: string } {
  const { name } = summary.person
  const amount = formatMinor(Math.abs(summary.balanceMinor))

  return summary.balanceMinor > 0
    ? {
        title: `${name} owes you ${amount}`,
        body: `You gave ${name} money that hasn't come back yet. Time to ask for it?`,
      }
    : {
        title: `You owe ${name} ${amount}`,
        body: `You took money from ${name} that you haven't returned yet.`,
      }
}

/** The Sunday summary text, or null when nothing is pending with anyone. */
export function weeklySummaryMessage(summaries: PersonSummary[]): { title: string; body: string } | null {
  const totals = ledgerTotals(summaries)
  if (totals.owedByCount === 0 && totals.owedToCount === 0) return null

  const parts: string[] = []
  if (totals.owedByCount > 0) {
    parts.push(
      `${formatMinor(totals.owedToUserMinor)} is owed to you by ${totals.owedByCount} ${totals.owedByCount === 1 ? 'person' : 'people'}`,
    )
  }
  if (totals.owedToCount > 0) {
    parts.push(
      `you owe ${formatMinor(totals.userOwesMinor)} to ${totals.owedToCount} ${totals.owedToCount === 1 ? 'person' : 'people'}`,
    )
  }

  const sentence = parts.join(' · ')
  return {
    title: 'Money pending with people',
    body: `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`,
  }
}
