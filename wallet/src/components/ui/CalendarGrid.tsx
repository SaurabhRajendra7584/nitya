import type { ReactNode } from 'react'
import { addDays, endOfMonth, format, getDay, parseISO, startOfMonth } from 'date-fns'
import clsx from 'clsx'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

interface CalendarGridProps {
  /** yyyy-MM — the month shown. */
  monthKey: string
  /** yyyy-MM-dd highlighted as the chosen day. */
  selected?: string | null
  today: string
  onSelect: (dateKey: string) => void
  minDate?: string
  maxDate?: string
  /** Small content under the day number (a dot, an amount…). */
  renderMeta?: (dateKey: string) => ReactNode
  /** Tints a day's cell, e.g. for spending intensity. 0..1. */
  heat?: (dateKey: string) => number
}

/** A Sunday-first month grid, shared by the date picker and the Calendar page. */
export function CalendarGrid({
  monthKey,
  selected,
  today,
  onSelect,
  minDate,
  maxDate,
  renderMeta,
  heat,
}: CalendarGridProps) {
  const first = startOfMonth(parseISO(`${monthKey}-01`))
  const daysInMonth = Number(format(endOfMonth(first), 'd'))
  const leadingBlanks = getDay(first)

  const cells: Array<string | null> = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => format(addDays(first, index), 'yyyy-MM-dd')),
  ]

  return (
    <div>
      <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-faint">
        {WEEKDAYS.map((day, index) => (
          <span key={index} className="py-1">
            {day}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((dateKey, index) => {
          if (!dateKey) return <span key={`blank-${index}`} />

          const isSelected = dateKey === selected
          const isToday = dateKey === today
          const isDisabled = (minDate !== undefined && dateKey < minDate) || (maxDate !== undefined && dateKey > maxDate)
          const intensity = heat?.(dateKey) ?? 0

          return (
            <button
              key={dateKey}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelect(dateKey)}
              aria-label={format(parseISO(dateKey), 'EEEE, d MMMM yyyy')}
              aria-pressed={isSelected}
              style={
                !isSelected && intensity > 0
                  ? { backgroundColor: `color-mix(in srgb, var(--color-accent-from) ${Math.round(10 + intensity * 30)}%, transparent)` }
                  : undefined
              }
              className={clsx(
                'flex min-h-11 flex-col items-center justify-center rounded-xl py-1 text-sm transition-all active:scale-95',
                isSelected
                  ? 'bg-gradient-to-br from-accent-from to-accent-to font-semibold text-on-accent shadow-md shadow-accent-from/30'
                  : isToday
                    ? 'font-semibold text-accent-ink ring-1 ring-accent-ink/60'
                    : 'text-content',
                isDisabled && 'pointer-events-none opacity-30',
              )}
            >
              <span className="tabular leading-none">{Number(dateKey.slice(8))}</span>
              {renderMeta && <span className="mt-0.5 flex h-3 items-center text-[9px] leading-none">{renderMeta(dateKey)}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
