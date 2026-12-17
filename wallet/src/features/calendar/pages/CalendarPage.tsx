import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, Repeat, HandCoins, Landmark } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { CalendarGrid } from '../../../components/ui/CalendarGrid'
import { formatDayHeading, formatMonthLabel, monthKeyOf, shiftMonth, todayKey } from '../../../lib/dates'
import { formatMinor } from '../../../lib/currency'
import { useExpensesForMonth } from '../../expenses/hooks/useExpensesForMonth'
import { useCategories } from '../../categories/hooks/useCategories'
import { useRecurringRules } from '../../recurring/hooks/useRecurringRules'
import { useDebtsWithOutstanding } from '../../debts/hooks/useDebts'
import { usePeople } from '../../people/hooks/usePeople'
import { ExpenseRow } from '../../expenses/components/ExpenseRow'
import type { Category } from '../../../types'

interface DayEvent {
  kind: 'bill' | 'debt' | 'person'
  label: string
  to: string
}

const EVENT_ICON = { bill: Repeat, debt: Landmark, person: HandCoins } as const
const EVENT_DOT = { bill: 'bg-warn', debt: 'bg-danger', person: 'bg-safe' } as const

function compactAmount(minor: number): string {
  const rupees = minor / 100
  if (rupees >= 100_000) return `${(rupees / 100_000).toFixed(rupees >= 1_000_000 ? 0 : 1)}L`
  if (rupees >= 1_000) return `${(rupees / 1_000).toFixed(rupees >= 10_000 ? 0 : 1)}k`
  return String(Math.round(rupees))
}

export function CalendarPage() {
  const location = useLocation()
  const today = todayKey()
  const [monthKey, setMonthKey] = useState(() => monthKeyOf(today))
  const [selected, setSelected] = useState(today)

  const expenses = useExpensesForMonth(monthKey)
  const categories = useCategories()
  const rules = useRecurringRules()
  const debts = useDebtsWithOutstanding()
  const people = usePeople()

  const categoriesById = useMemo(() => {
    const map = new Map<number, Category>()
    for (const category of categories ?? []) map.set(category.id, category)
    return map
  }, [categories])

  const totalsByDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const expense of expenses ?? []) map.set(expense.date, (map.get(expense.date) ?? 0) + expense.amountMinor)
    return map
  }, [expenses])

  const eventsByDay = useMemo(() => {
    const map = new Map<string, DayEvent[]>()
    const add = (date: string | null | undefined, event: DayEvent) => {
      if (!date) return
      map.set(date, [...(map.get(date) ?? []), event])
    }
    for (const rule of rules ?? []) {
      if (rule.isActive) add(rule.nextRunDate, { kind: 'bill', label: `${rule.label} · ${formatMinor(rule.templateAmountMinor)}`, to: '/recurring' })
    }
    for (const debt of debts ?? []) {
      if (!debt.isSettled && debt.outstandingMinor > 0) {
        const verb = debt.type === 'lent' ? 'Collect from' : 'Pay'
        add(debt.dueDate, { kind: 'debt', label: `${verb} ${debt.counterparty} · ${formatMinor(debt.outstandingMinor)}`, to: '/debts' })
      }
    }
    for (const person of people ?? []) {
      add(person.remindOn, { kind: 'person', label: `Reminder: ${person.name}`, to: `/people/${person.id}` })
    }
    return map
  }, [rules, debts, people])

  const monthTotal = useMemo(() => Array.from(totalsByDay.values()).reduce((sum, value) => sum + value, 0), [totalsByDay])
  const maxDay = Math.max(0, ...totalsByDay.values())
  const dayExpenses = (expenses ?? []).filter((expense) => expense.date === selected)
  const dayTotal = totalsByDay.get(selected) ?? 0
  const dayEvents = eventsByDay.get(selected) ?? []
  const spendDays = totalsByDay.size

  function changeMonth(delta: number) {
    const next = shiftMonth(monthKey, delta)
    setMonthKey(next)
    setSelected(next === monthKeyOf(today) ? today : `${next}-01`)
  }

  return (
    <div className="space-y-4 px-4 pt-6">
      <h1 className="text-lg font-medium tracking-tight">Calendar</h1>

      <Card className="space-y-3 !p-3">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month" className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed">
            <ChevronLeft size={20} />
          </button>
          <div className="text-center">
            <p className="text-[1rem] font-semibold tracking-tight">{formatMonthLabel(monthKey)}</p>
            <p className="tabular text-xs text-subtle">
              {formatMinor(monthTotal)} across {spendDays} day{spendDays === 1 ? '' : 's'}
            </p>
          </div>
          <button type="button" onClick={() => changeMonth(1)} aria-label="Next month" className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed">
            <ChevronRight size={20} />
          </button>
        </div>

        <CalendarGrid
          monthKey={monthKey}
          selected={selected}
          today={today}
          onSelect={setSelected}
          heat={(date) => (maxDay > 0 ? (totalsByDay.get(date) ?? 0) / maxDay : 0)}
          renderMeta={(date) => {
            const total = totalsByDay.get(date)
            const events = eventsByDay.get(date)
            return (
              <>
                {total ? <span className="tabular text-faint">{compactAmount(total)}</span> : null}
                {events?.slice(0, 3).map((event, index) => (
                  <span key={index} className={`ml-0.5 h-1.5 w-1.5 rounded-full ${EVENT_DOT[event.kind]}`} />
                ))}
              </>
            )
          }}
        />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-faint">
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-warn" />Bill due</span>
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-danger" />Debt due</span>
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-safe" />Reminder</span>
          <span>Darker day = more spent</span>
        </div>
      </Card>

      <div className="flex items-end justify-between px-1">
        <div>
          <p className="text-sm font-medium">{selected === today ? 'Today' : formatDayHeading(selected)}</p>
          <p className="tabular text-2xl font-semibold">{formatMinor(dayTotal)}</p>
        </div>
        <Link
          to="/expenses/new"
          state={{ backgroundLocation: location, date: selected }}
          className="flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-to-br from-accent-from to-accent-to px-4 text-sm font-medium text-on-accent shadow-md shadow-accent-from/30 active:scale-95"
        >
          <Plus size={16} /> Add
        </Link>
      </div>

      {dayEvents.length > 0 && (
        <div className="space-y-2">
          {dayEvents.map((event, index) => {
            const Icon = EVENT_ICON[event.kind]
            return (
              <Link key={index} to={event.to}>
                <Card className="flex items-center gap-3 !py-3">
                  <Icon size={18} className="shrink-0 text-accent-ink" />
                  <span className="min-w-0 flex-1 truncate text-sm">{event.label}</span>
                  <ChevronRight size={16} className="text-faint" />
                </Card>
              </Link>
            )
          })}
        </div>
      )}

      {expenses === undefined ? (
        <Card className="h-24 animate-pulse bg-skeleton" />
      ) : dayExpenses.length > 0 ? (
        <Card className="!py-0 divide-y divide-line-soft">
          {dayExpenses.map((expense) => (
            <ExpenseRow key={expense.id} expense={expense} category={categoriesById.get(expense.categoryId)} />
          ))}
        </Card>
      ) : (
        <Card className="py-8 text-center text-sm text-subtle">
          {dayEvents.length > 0 ? 'No spending on this day yet.' : 'Nothing on this day.'}
        </Card>
      )}
    </div>
  )
}
