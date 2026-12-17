import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { addDays, format, parseISO } from 'date-fns'
import { CalendarGrid } from './CalendarGrid'
import { formatMonthLabel, monthKeyOf, shiftMonth, todayKey } from '../../lib/dates'

interface DateFieldProps {
  /** yyyy-MM-dd, or '' for "no date". */
  value: string
  /** Same shape as an <input>'s onChange, so existing handlers keep working. */
  onChange: (event: { target: { value: string } }) => void
  min?: string
  max?: string
  /** Shows a Clear action — for optional dates. */
  clearable?: boolean
  placeholder?: string
  'aria-label'?: string
}

function describe(value: string): string {
  const today = todayKey()
  if (value === today) return `Today · ${format(parseISO(value), 'd MMM yyyy')}`
  if (value === format(addDays(parseISO(today), -1), 'yyyy-MM-dd')) return `Yesterday · ${format(parseISO(value), 'd MMM yyyy')}`
  return format(parseISO(value), 'EEE, d MMM yyyy')
}

/** Replaces the browser's native date input with an in-app month calendar sheet. */
export function DateField({ value, onChange, min, max, clearable, placeholder = 'Pick a date', ...rest }: DateFieldProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [monthKey, setMonthKey] = useState(() => monthKeyOf(value || todayKey()))
  const today = todayKey()

  useEffect(() => {
    if (!isOpen) return
    // Captured on window so Escape closes only this picker, not the sheet it sits in.
    function handleKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      event.preventDefault()
      setIsOpen(false)
    }
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [isOpen])

  function open() {
    setMonthKey(monthKeyOf(value || today))
    setIsOpen(true)
  }

  function choose(dateKey: string) {
    onChange({ target: { value: dateKey } })
    setIsOpen(false)
  }

  const canGoNext = max === undefined || shiftMonth(monthKey, 1) + '-01' <= max
  const canGoPrev = min === undefined || monthKeyOf(min) < monthKey

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label={rest['aria-label']}
        aria-haspopup="dialog"
        className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-left text-sm text-content transition-colors active:bg-pressed focus:border-accent-to/50 focus:outline-none"
      >
        <CalendarDays size={16} className="shrink-0 text-accent-ink" />
        <span className={value ? '' : 'text-faint'}>{value ? describe(value) : placeholder}</span>
      </button>

      {isOpen &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-end justify-center" role="dialog" aria-modal="true" aria-label="Choose a date">
            <button type="button" aria-label="Close calendar" className="absolute inset-0 bg-backdrop" onClick={() => setIsOpen(false)} />
            <div className="pb-safe relative w-full max-w-md animate-drop-in rounded-t-3xl border border-line-soft bg-surface p-4 shadow-2xl">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />

              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMonthKey(shiftMonth(monthKey, -1))}
                  disabled={!canGoPrev}
                  aria-label="Previous month"
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed disabled:opacity-30"
                >
                  <ChevronLeft size={20} />
                </button>
                <p className="text-[1rem] font-semibold tracking-tight">{formatMonthLabel(monthKey)}</p>
                <button
                  type="button"
                  onClick={() => setMonthKey(shiftMonth(monthKey, 1))}
                  disabled={!canGoNext}
                  aria-label="Next month"
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed disabled:opacity-30"
                >
                  <ChevronRight size={20} />
                </button>
              </div>

              <CalendarGrid monthKey={monthKey} selected={value || null} today={today} onSelect={choose} minDate={min} maxDate={max} />

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => choose(today)}
                  disabled={(min !== undefined && today < min) || (max !== undefined && today > max)}
                  className="flex-1 rounded-xl bg-elevated py-2.5 text-sm font-medium text-content active:bg-pressed disabled:opacity-40"
                >
                  Today
                </button>
                {clearable && value && (
                  <button
                    type="button"
                    onClick={() => choose('')}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-elevated py-2.5 text-sm font-medium text-muted active:bg-pressed"
                  >
                    <X size={14} /> Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="flex-1 rounded-xl border border-line py-2.5 text-sm font-medium text-muted active:bg-pressed"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
