import { addMonths, format, parseISO } from 'date-fns'

export function todayKey(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function monthKeyOf(dateKey: string): string {
  return dateKey.slice(0, 7)
}

export function dayOfMonthOf(dateKey: string): number {
  return Number(dateKey.slice(8, 10))
}

export function formatDayHeading(dateKey: string): string {
  return format(parseISO(dateKey), 'EEEE, MMM d')
}

export function formatShortDate(dateKey: string): string {
  return format(parseISO(dateKey), 'MMM d, yyyy')
}

export function formatMonthLabel(monthKey: string): string {
  return format(parseISO(`${monthKey}-01`), 'MMMM yyyy')
}

export function shiftMonth(monthKey: string, delta: number): string {
  return format(addMonths(parseISO(`${monthKey}-01`), delta), 'yyyy-MM')
}

export function groupByDay<T extends { date: string }>(
  items: T[],
): Array<{ date: string; items: T[] }> {
  const groups = new Map<string, T[]>()

  for (const item of items) {
    const existing = groups.get(item.date)
    if (existing) {
      existing.push(item)
    } else {
      groups.set(item.date, [item])
    }
  }

  return Array.from(groups, ([date, groupItems]) => ({ date, items: groupItems }))
}
