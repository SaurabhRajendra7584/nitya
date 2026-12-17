import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { addDays, addMonths, format } from 'date-fns'
import clsx from 'clsx'
import { ArrowDownLeft, ArrowUpRight, Bell, ChevronLeft, Pencil } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { updatePerson } from '../../../db/repositories/people'
import { formatMinor, toEditableAmount } from '../../../lib/currency'
import { formatShortDate, todayKey } from '../../../lib/dates'
import { personBalance } from '../../../lib/ledger'
import { ensureNotificationPermission } from '../../../lib/notifications'
import { useAccounts } from '../../accounts/hooks/useAccounts'
import { useCategories } from '../../categories/hooks/useCategories'
import { usePersonLedger } from '../hooks/usePeople'
import { balanceHeadline, reminderDaysLeft, reminderLabel } from '../lib/ledger'
import { PersonEntrySheet, type EntryPreset } from '../components/PersonEntrySheet'
import { UpiSettle } from '../components/UpiSettle'
import { PersonFormSheet } from '../components/PersonFormSheet'
import type { PersonEntry } from '../../../types'
import { DateField } from '../../../components/ui/DateField'

type SheetState = { kind: 'entry'; entry?: PersonEntry; preset?: EntryPreset } | { kind: 'person' } | null

const REMINDER_SHORTCUTS: Array<{ label: string; dateFrom: () => Date }> = [
  { label: 'In 1 week', dateFrom: () => addDays(new Date(), 7) },
  { label: 'In 2 weeks', dateFrom: () => addDays(new Date(), 14) },
  { label: 'In 1 month', dateFrom: () => addMonths(new Date(), 1) },
]

function BackHeader({ title, onEdit }: { title: string; onEdit?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <Link
          to="/people"
          aria-label="Back to People"
          className="-ml-2 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <ChevronLeft size={20} />
        </Link>
        <h1 className="truncate text-lg font-medium tracking-tight">{title}</h1>
      </div>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label="Edit person"
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <Pencil size={18} />
        </button>
      )}
    </div>
  )
}

export function PersonDetailPage() {
  const params = useParams<{ id: string }>()
  const personId = Number(params.id)
  const navigate = useNavigate()
  const ledger = usePersonLedger(Number.isInteger(personId) ? personId : -1)
  const categories = useCategories()
  const accounts = useAccounts()
  const [sheet, setSheet] = useState<SheetState>(null)
  const [reminderError, setReminderError] = useState<string | null>(null)
  const [permissionDenied, setPermissionDenied] = useState(false)

  if (ledger === undefined) {
    return (
      <div className="space-y-4 px-4 pt-6">
        <BackHeader title="Person" />
        <Card className="h-32 animate-pulse bg-skeleton" />
        <Card className="h-24 animate-pulse bg-skeleton" />
      </div>
    )
  }

  const { person, entries } = ledger

  if (person === null) {
    return (
      <div className="space-y-4 px-4 pt-6">
        <BackHeader title="Person" />
        <Card className="space-y-2 text-sm text-subtle">
          <p className="font-medium text-muted">This person isn&apos;t here anymore</p>
          <Link to="/people" className="text-xs text-accent-ink underline">
            Back to People
          </Link>
        </Card>
      </div>
    )
  }

  const balanceMinor = personBalance(entries)
  const gaveMinor = entries
    .filter((entry) => entry.direction === 'gave')
    .reduce((sum, entry) => sum + entry.amountMinor, 0)
  const gotMinor = entries
    .filter((entry) => entry.direction === 'got')
    .reduce((sum, entry) => sum + entry.amountMinor, 0)

  const categoriesById = new Map((categories ?? []).map((category) => [category.id, category]))
  const accountsById = new Map((accounts ?? []).map((account) => [account.id, account]))
  const tone = balanceMinor > 0 ? 'text-safe' : balanceMinor < 0 ? 'text-danger' : 'text-faint'
  const daysLeft = reminderDaysLeft(person.remindOn, balanceMinor, todayKey())

  function settleUp() {
    // Whatever brings the balance back to zero: they pay me back, or I pay them back.
    setSheet({
      kind: 'entry',
      preset: {
        direction: balanceMinor > 0 ? 'got' : 'gave',
        amount: toEditableAmount(Math.abs(balanceMinor)),
        note: 'Settled up',
      },
    })
  }

  async function setReminder(date: string | null) {
    setReminderError(null)
    try {
      if (date) {
        // Before saving: the reminders are re-scheduled as soon as the date lands.
        const granted = await ensureNotificationPermission()
        setPermissionDenied(Capacitor.isNativePlatform() && !granted)
      }
      await updatePerson(person!.id, { remindOn: date })
    } catch (err) {
      setReminderError(err instanceof Error ? err.message : 'Could not save the reminder.')
    }
  }

  return (
    <div className="space-y-4 px-4 pt-6">
      <BackHeader title={person.name} onEdit={() => setSheet({ kind: 'person' })} />

      <Card className="space-y-1 text-center">
        <p className="text-sm text-subtle">{balanceHeadline(balanceMinor, person.name)}</p>
        {balanceMinor !== 0 && (
          <p className={clsx('tabular text-4xl font-semibold', tone)}>{formatMinor(Math.abs(balanceMinor))}</p>
        )}
        <p className="text-xs text-faint">
          You gave {formatMinor(gaveMinor)} · You got {formatMinor(gotMinor)}
        </p>
        {person.note && <p className="pt-1 text-xs text-subtle">{person.note}</p>}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setSheet({ kind: 'entry', preset: { direction: 'gave' } })}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-safe/30 bg-safe/10 text-sm font-medium text-safe transition-transform active:scale-[0.98]"
        >
          <ArrowUpRight size={16} />I gave
        </button>
        <button
          type="button"
          onClick={() => setSheet({ kind: 'entry', preset: { direction: 'got' } })}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-danger/30 bg-danger/10 text-sm font-medium text-danger transition-transform active:scale-[0.98]"
        >
          <ArrowDownLeft size={16} />I got
        </button>
      </div>

      {balanceMinor !== 0 && (
        <button
          type="button"
          onClick={settleUp}
          className="min-h-11 w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
        >
          Settle up · {formatMinor(Math.abs(balanceMinor))}
        </button>
      )}

      <UpiSettle person={person} balanceMinor={balanceMinor} />

      {balanceMinor !== 0 && (
        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <Bell size={18} className="shrink-0 text-accent-ink" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Remind me</p>
              <p
                className={clsx(
                  'text-xs',
                  daysLeft !== null && daysLeft <= 0 ? 'text-warn' : 'text-faint',
                )}
              >
                {daysLeft !== null ? reminderLabel(daysLeft) : 'No reminder set'}
              </p>
            </div>
            {person.remindOn && (
              <button
                type="button"
                onClick={() => setReminder(null)}
                className="min-h-11 rounded-xl px-3 text-xs font-medium text-subtle active:bg-pressed"
              >
                Clear
              </button>
            )}
          </div>

          <DateField
 clearable
            aria-label="Reminder date"
            value={person.remindOn ?? ''}
            min={todayKey()}
            onChange={(event) => setReminder(event.target.value || null)}
          />

          <div className="flex flex-wrap gap-2">
            {REMINDER_SHORTCUTS.map((shortcut) => (
              <button
                key={shortcut.label}
                type="button"
                onClick={() => setReminder(format(shortcut.dateFrom(), 'yyyy-MM-dd'))}
                className="min-h-9 rounded-full border border-line px-3 text-xs font-medium text-muted active:bg-pressed"
              >
                {shortcut.label}
              </button>
            ))}
          </div>

          {reminderError && <p className="text-xs text-danger">{reminderError}</p>}
          {permissionDenied && (
            <p className="text-xs text-danger">
              Notifications are blocked for this app — enable them in your phone&apos;s system settings
              to get this reminder. It still shows on Home.
            </p>
          )}
          <p className="text-xs text-faint">
            {Capacitor.isNativePlatform()
              ? 'A notification at 9 AM that day. It also shows on Home until this is settled.'
              : 'Shows on Home when the day comes. Phone notifications work in the Android app.'}
          </p>
        </Card>
      )}

      {entries.length === 0 ? (
        <Card className="py-6 text-center text-sm text-faint">No entries yet.</Card>
      ) : (
        <div className="space-y-1">
          <p className="px-1 text-xs font-medium text-faint">History</p>
          <Card className="!py-0 divide-y divide-line-soft overflow-hidden">
            {entries.map((entry) => {
              const isGave = entry.direction === 'gave'
              const category = entry.categoryId === null ? undefined : categoriesById.get(entry.categoryId)
              const account = entry.accountId === null ? undefined : accountsById.get(entry.accountId)

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSheet({ kind: 'entry', entry })}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-pressed"
                >
                  <span
                    aria-hidden="true"
                    className={clsx(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                      isGave ? 'bg-safe/15 text-safe' : 'bg-danger/15 text-danger',
                    )}
                  >
                    {isGave ? <ArrowUpRight size={16} /> : <ArrowDownLeft size={16} />}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {entry.note || (isGave ? 'You gave' : 'You got')}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-faint">
                      <span>{formatShortDate(entry.date)}</span>
                      {category && (
                        <span className="flex items-center gap-1">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: category.color }}
                          />
                          {category.name}
                        </span>
                      )}
                      {account && <span>· {account.name}</span>}
                    </p>
                  </div>

                  <p className={clsx('tabular shrink-0 text-sm font-semibold', isGave ? 'text-safe' : 'text-danger')}>
                    {formatMinor(entry.amountMinor)}
                  </p>
                </button>
              )
            })}
          </Card>
        </div>
      )}

      {sheet?.kind === 'entry' && (
        <PersonEntrySheet
          person={person}
          entry={sheet.entry}
          preset={sheet.preset}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'person' && (
        <PersonFormSheet
          person={person}
          entryCount={entries.length}
          onClose={() => setSheet(null)}
          onDeleted={() => navigate('/people', { replace: true })}
        />
      )}
    </div>
  )
}
