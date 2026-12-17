import { addMonths, differenceInCalendarDays, format, parseISO } from 'date-fns'
import type { Account, Expense, Transfer } from '../../../types'

export interface CardBill {
  account: Account
  /** What's owed on the card in total right now — a card balance below zero. */
  outstandingMinor: number
  /** Spend since the last statement closed: it lands on the next bill. */
  unbilledMinor: number
  /** Set only when both billing days are. */
  statement: {
    closedOn: string
    billMinor: number
    paidMinor: number
    remainingMinor: number
    dueDate: string
    daysLeft: number
  } | null
}

function keyOf(year: number, monthIndex: number, day: number): string {
  return format(new Date(year, monthIndex, day), 'yyyy-MM-dd')
}

/** Most recent day, on or before `today`, that is the given day of a month. */
export function lastOccurrenceOnOrBefore(day: number, today: string): string {
  const now = parseISO(today)
  const thisMonth = keyOf(now.getFullYear(), now.getMonth(), day)
  if (thisMonth <= today) return thisMonth
  const previous = addMonths(now, -1)
  return keyOf(previous.getFullYear(), previous.getMonth(), day)
}

/** First occurrence of `day` of a month strictly after `afterDate`. */
export function firstOccurrenceAfter(day: number, afterDate: string): string {
  const after = parseISO(afterDate)
  const sameMonth = keyOf(after.getFullYear(), after.getMonth(), day)
  if (sameMonth > afterDate) return sameMonth
  const next = addMonths(after, 1)
  return keyOf(next.getFullYear(), next.getMonth(), day)
}

export function computeCardBill(
  account: Account,
  balanceMinor: number,
  expenses: Expense[],
  transfers: Transfer[],
  today: string,
): CardBill {
  const mine = expenses.filter((expense) => expense.accountId === account.id)
  const outstandingMinor = Math.max(0, -balanceMinor)
  const { statementDay, dueDay } = account

  if (!statementDay || !dueDay) {
    return { account, outstandingMinor, unbilledMinor: 0, statement: null }
  }

  const closedOn = lastOccurrenceOnOrBefore(statementDay, today)
  const previousClose = format(addMonths(parseISO(closedOn), -1), 'yyyy-MM-dd')

  const sum = (rows: Array<{ amountMinor: number }>) =>
    rows.reduce((total, row) => total + row.amountMinor, 0)

  const billMinor = sum(mine.filter((expense) => expense.date > previousClose && expense.date <= closedOn))
  const unbilledMinor = sum(mine.filter((expense) => expense.date > closedOn && expense.date <= today))
  const paidMinor = sum(
    transfers.filter(
      (transfer) => transfer.toAccountId === account.id && transfer.date > closedOn && transfer.date <= today,
    ),
  )
  const dueDate = firstOccurrenceAfter(dueDay, closedOn)

  return {
    account,
    outstandingMinor,
    unbilledMinor,
    statement: {
      closedOn,
      billMinor,
      paidMinor,
      remainingMinor: Math.max(0, billMinor - paidMinor),
      dueDate,
      daysLeft: differenceInCalendarDays(parseISO(dueDate), parseISO(today)),
    },
  }
}

/** The next `count` due dates strictly after today, for scheduling reminders. */
export function upcomingDueDates(dueDay: number, today: string, count: number): string[] {
  const dates: string[] = []
  let cursor = today
  for (let i = 0; i < count; i += 1) {
    cursor = firstOccurrenceAfter(dueDay, cursor)
    dates.push(cursor)
  }
  return dates
}
