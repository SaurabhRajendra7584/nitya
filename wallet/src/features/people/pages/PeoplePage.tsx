import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { ChevronLeft, ChevronRight, Plus, Users } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { formatShortDate, todayKey } from '../../../lib/dates'
import { usePeopleSummaries } from '../hooks/usePeople'
import { ledgerTotals, reminderDaysLeft, reminderShortLabel, type PersonSummary } from '../lib/ledger'
import { PersonEntrySheet } from '../components/PersonEntrySheet'
import { WeeklyReminderToggle } from '../components/WeeklyReminderToggle'

function plural(count: number): string {
  return `${count} ${count === 1 ? 'person' : 'people'}`
}

function PersonRow({ summary, today }: { summary: PersonSummary; today: string }) {
  const { person, balanceMinor, lastDate } = summary
  const daysLeft = reminderDaysLeft(person.remindOn, balanceMinor, today)

  const subtitle =
    daysLeft !== null
      ? { text: reminderShortLabel(daysLeft), tone: daysLeft <= 0 ? 'text-warn' : 'text-faint' }
      : person.note
        ? { text: person.note, tone: 'text-faint' }
        : lastDate
          ? { text: `Last entry ${formatShortDate(lastDate)}`, tone: 'text-faint' }
          : { text: 'No entries yet', tone: 'text-faint' }

  const tone = balanceMinor > 0 ? 'text-safe' : balanceMinor < 0 ? 'text-danger' : 'text-faint'

  return (
    <Link to={`/people/${person.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 active:bg-pressed">
      <span
        aria-hidden="true"
        className={clsx(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
          balanceMinor > 0 && 'bg-safe/15 text-safe',
          balanceMinor < 0 && 'bg-danger/15 text-danger',
          balanceMinor === 0 && 'bg-pressed text-faint',
        )}
      >
        {person.name.charAt(0).toUpperCase()}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{person.name}</p>
        <p className={clsx('truncate text-xs', subtitle.tone)}>{subtitle.text}</p>
      </div>

      <div className="shrink-0 text-right">
        <p className={clsx('tabular text-sm font-semibold', tone)}>
          {balanceMinor === 0 ? 'Settled' : formatMinor(Math.abs(balanceMinor))}
        </p>
        {balanceMinor !== 0 && (
          <p className="text-xs text-faint">{balanceMinor > 0 ? 'owes you' : 'you owe'}</p>
        )}
      </div>

      <ChevronRight size={16} className="shrink-0 text-faint" />
    </Link>
  )
}

export function PeoplePage() {
  const navigate = useNavigate()
  const summaries = usePeopleSummaries()
  const [isAdding, setIsAdding] = useState(false)
  const today = todayKey()
  const totals = summaries && ledgerTotals(summaries)

  return (
    <div className="space-y-4 px-4 pt-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="-ml-2 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
          >
            <ChevronLeft size={20} />
          </button>
          <h1 className="text-lg font-medium tracking-tight">People</h1>
        </div>
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          aria-label="Add entry"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-gradient-to-br from-accent-from to-accent-to text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
        >
          <Plus size={18} strokeWidth={2.5} />
        </button>
      </div>

      {totals === undefined ? (
        <Card className="h-24 animate-pulse bg-skeleton" />
      ) : (
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs text-faint">They owe you</p>
            <p className="tabular text-lg font-semibold text-safe">{formatMinor(totals.owedToUserMinor)}</p>
            <p className="text-xs text-faint">{plural(totals.owedByCount)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-faint">You owe</p>
            <p className="tabular text-lg font-semibold text-danger">{formatMinor(totals.userOwesMinor)}</p>
            <p className="text-xs text-faint">{plural(totals.owedToCount)}</p>
          </div>
        </Card>
      )}

      <WeeklyReminderToggle />

      {summaries === undefined ? (
        <Card className="h-24 animate-pulse bg-skeleton" />
      ) : summaries.length === 0 ? (
        <Card className="space-y-3 text-sm text-subtle">
          <Users size={20} className="text-accent-ink" />
          <p className="font-medium text-muted">No one here yet</p>
          <p className="text-xs text-faint">
            Add someone you gave money to or took money from — a friend, family, a landlord. You&apos;ll
            always see who owes whom, and can set a reminder. It isn&apos;t a spending category, so it
            never touches your budgets.
          </p>
          <button
            type="button"
            onClick={() => setIsAdding(true)}
            className="min-h-11 w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
          >
            Add the first entry
          </button>
        </Card>
      ) : (
        <Card className="!py-0 divide-y divide-line-soft overflow-hidden">
          {summaries.map((summary) => (
            <PersonRow key={summary.person.id} summary={summary} today={today} />
          ))}
        </Card>
      )}

      <p className="px-1 pb-2 text-xs text-faint">
        For loans with a due date and part-payments, use{' '}
        <Link to="/debts" className="text-accent-ink underline">
          Debts &amp; loans
        </Link>
        . People is for everyday give-and-take you want to be reminded about.
      </p>

      {isAdding && <PersonEntrySheet onClose={() => setIsAdding(false)} />}
    </div>
  )
}
