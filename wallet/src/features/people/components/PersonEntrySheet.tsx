import { useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import clsx from 'clsx'
import { Plus, X } from 'lucide-react'
import { createCategory } from '../../../db/repositories/categories'
import {
  createPersonEntry,
  deletePersonEntry,
  normalizePersonName,
  restorePersonEntry,
  updatePersonEntry,
} from '../../../db/repositories/people'
import { showNotice } from '../../../lib/notice'
import { formatMinor, parseAmount, toEditableAmount, toMinor } from '../../../lib/currency'
import { todayKey } from '../../../lib/dates'
import { confirmHaptic } from '../../../lib/haptics'
import { ensureNotificationPermission } from '../../../lib/notifications'
import { CATEGORY_COLOR_SWATCHES } from '../../../lib/categoryPalette'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import { AccountPicker } from '../../accounts/components/AccountPicker'
import { useAccounts } from '../../accounts/hooks/useAccounts'
import { CategoryPicker } from '../../categories/components/CategoryPicker'
import { useCategories } from '../../categories/hooks/useCategories'
import { usePeople, usePeopleSummaries } from '../hooks/usePeople'
import { balanceHeadline } from '../lib/ledger'
import type { Person, PersonEntry, PersonEntryDirection } from '../../../types'
import { DateField } from '../../../components/ui/DateField'

export interface EntryPreset {
  direction: PersonEntryDirection
  amount?: string
  note?: string
}

// Offered as one-tap labels until the user has made their own — the two
// obvious names for money that isn't spending.
const QUICK_CATEGORIES = [
  { name: 'Lending', icon: 'PiggyBank', color: '#10b981' },
  { name: 'Borrowing', icon: 'Receipt', color: '#f43f5e' },
]

function sameName(a: string, b: string): boolean {
  return normalizePersonName(a).toLocaleLowerCase() === normalizePersonName(b).toLocaleLowerCase()
}

/** One sentence on what this entry does to the running balance, so "gave"/"got" is never ambiguous. */
function effectHint(direction: PersonEntryDirection, balanceMinor: number, who: string): string {
  const subject = who.charAt(0).toUpperCase() + who.slice(1)

  if (direction === 'gave') {
    if (balanceMinor > 0) return `Adds to what ${who} already owes you.`
    if (balanceMinor < 0) return `Counts as paying back what you owe ${who}.`
    return `${subject} will owe you this until it's paid back.`
  }

  if (balanceMinor > 0) return `Counts as ${who} paying back what they owe you.`
  if (balanceMinor < 0) return `Adds to what you already owe ${who}.`
  return `You'll owe ${who} this until you pay it back.`
}

/**
 * Add or edit one give/get entry with a person. Adding with a fixed `person`
 * (their page) or a typed name (the People list) both work — an unknown name
 * simply creates the person.
 */
export function PersonEntrySheet({
  person,
  entry,
  preset,
  onClose,
}: {
  /** Fixes who the entry is with. Omit to let the user type a name. */
  person?: Person
  /** Present when editing. */
  entry?: PersonEntry
  preset?: EntryPreset
  onClose: () => void
}) {
  const isEditing = entry !== undefined
  const accounts = useAccounts()
  const categories = useCategories()
  const people = usePeople()
  const summaries = usePeopleSummaries()

  const [name, setName] = useState('')
  const [direction, setDirection] = useState<PersonEntryDirection>(
    entry?.direction ?? preset?.direction ?? 'gave',
  )
  const [amount, setAmount] = useState(
    entry ? toEditableAmount(entry.amountMinor) : (preset?.amount ?? ''),
  )
  const [date, setDate] = useState(entry?.date ?? todayKey())
  const [note, setNote] = useState(entry?.note ?? preset?.note ?? '')
  const [categoryId, setCategoryId] = useState<number | null>(entry?.categoryId ?? null)
  const [accountId, setAccountId] = useState<number | null>(entry?.accountId ?? null)
  // A reminder date that has already passed isn't worth carrying into a new entry.
  const [remindOn, setRemindOn] = useState(
    person?.remindOn && person.remindOn >= todayKey() ? person.remindOn : '',
  )
  const [newCategoryName, setNewCategoryName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const isAddingCategory = useRef(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  const typedName = normalizePersonName(name)
  const matched = person ?? people?.find((candidate) => sameName(candidate.name, typedName))
  const who = matched?.name ?? (typedName || 'this person')
  const currentBalance = matched
    ? (summaries?.find((summary) => summary.person.id === matched.id)?.balanceMinor ?? 0)
    : 0
  // While editing, the entry is already part of the balance it would be judged against.
  const balanceWithoutEntry = entry
    ? currentBalance - (entry.direction === 'gave' ? entry.amountMinor : -entry.amountMinor)
    : currentBalance

  const suggestions = (people ?? [])
    .filter((candidate) => typedName === '' || sameName(candidate.name, typedName) || candidate.name.toLocaleLowerCase().includes(typedName.toLocaleLowerCase()))
    .slice(0, 6)

  const pickableAccounts = (accounts ?? []).filter(
    (account) => !account.isArchived || account.id === accountId,
  )
  const chosenAccount = accounts?.find((account) => account.id === accountId)

  // Held back until the categories have loaded, so a label that already exists never flashes up as "missing".
  const missingQuickCategories =
    categories === undefined
      ? []
      : QUICK_CATEGORIES.filter((quick) => !categories.some((category) => sameName(category.name, quick.name)))

  async function addCategory(rawName: string, icon = 'MoreHorizontal', color?: string) {
    const trimmed = rawName.trim()
    if (!trimmed) {
      setNewCategoryName(null)
      return
    }

    const existing = categories?.find((category) => sameName(category.name, trimmed))
    if (existing) {
      setCategoryId(existing.id)
      setNewCategoryName(null)
      return
    }

    // A second tap before the first save has landed would otherwise add the same label twice.
    if (isAddingCategory.current) return
    isAddingCategory.current = true

    try {
      const id = await createCategory({
        name: trimmed,
        icon,
        color: color ?? CATEGORY_COLOR_SWATCHES[(categories?.length ?? 0) % CATEGORY_COLOR_SWATCHES.length],
      })
      setCategoryId(id)
      setNewCategoryName(null)
    } catch {
      setError('Could not add that category. Try again.')
    } finally {
      isAddingCategory.current = false
    }
  }

  async function handleSubmit() {
    if (!isEditing && !person && !typedName) {
      setError('Who is this with? Type a name.')
      return
    }

    const amountMinor = parseAmount(amount)
    if (amountMinor === null || amountMinor <= 0) {
      setError('Enter an amount greater than 0.')
      return
    }

    if (!date.trim()) {
      setError('Date is required.')
      return
    }

    setIsSaving(true)
    try {
      if (entry) {
        await updatePersonEntry(entry.id, {
          direction,
          amountMinor: toMinor(amount),
          date,
          note,
          categoryId,
          accountId,
        })
      } else {
        const reminder = remindOn.trim() || null
        // Asked before saving: the reminders are re-scheduled the moment the
        // entry lands, and that needs the permission already in place.
        if (reminder) await ensureNotificationPermission()

        await createPersonEntry({
          personId: person?.id,
          personName: person ? undefined : typedName,
          direction,
          amountMinor: toMinor(amount),
          date,
          note,
          categoryId,
          accountId,
          remindOn: reminder,
        })
        void confirmHaptic()
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this entry. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    if (!entry) return

    setIsSaving(true)
    try {
      const removed = await deletePersonEntry(entry.id)
      onClose()
      if (removed) {
        showNotice({
          message: 'Deleted entry',
          action: {
            label: 'Undo',
            run: () => {
              restorePersonEntry(removed).catch(() =>
                showNotice({ message: 'Could not restore that entry.', tone: 'warning' }),
              )
            },
          },
        })
      }
    } catch {
      setError('Could not delete this entry. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={isEditing ? 'Edit entry' : 'Add entry'}
        className="max-h-[90vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">
            {isEditing ? 'Edit entry' : person ? `Entry with ${person.name}` : 'Add entry'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-5">
          {!person && !isEditing && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">Who is it with?</label>
              <input
                type="text"
                autoFocus
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  if (error) setError(null)
                }}
                placeholder="Name"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
              />
              {suggestions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {suggestions.map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => {
                        setName(candidate.name)
                        if (error) setError(null)
                      }}
                      className={clsx(
                        'min-h-9 rounded-full border px-3 text-xs font-medium',
                        sameName(candidate.name, typedName)
                          ? 'border-accent-to bg-pressed text-accent-ink'
                          : 'border-line text-muted',
                      )}
                    >
                      {candidate.name}
                    </button>
                  ))}
                </div>
              )}
              {typedName && !matched && (
                <p className="mt-1.5 text-xs text-faint">New person — {typedName} will be added.</p>
              )}
              {typedName && matched && (
                <p className="mt-1.5 text-xs text-faint">
                  Already in your list · {balanceHeadline(currentBalance, matched.name)}
                  {currentBalance !== 0 && ` ${formatMinor(Math.abs(currentBalance))}`}
                </p>
              )}
            </div>
          )}

          <div>
            <div className="flex rounded-xl border border-line p-1">
              <button
                type="button"
                onClick={() => setDirection('gave')}
                className={clsx(
                  'flex-1 rounded-lg py-2 text-sm font-medium transition-colors',
                  direction === 'gave' ? 'bg-safe/15 text-safe' : 'text-faint',
                )}
              >
                I gave
              </button>
              <button
                type="button"
                onClick={() => setDirection('got')}
                className={clsx(
                  'flex-1 rounded-lg py-2 text-sm font-medium transition-colors',
                  direction === 'got' ? 'bg-danger/15 text-danger' : 'text-faint',
                )}
              >
                I got
              </button>
            </div>
            <p className="mt-1.5 text-xs text-faint">{effectHint(direction, balanceWithoutEntry, who)}</p>
          </div>

          <input
            type="text"
            inputMode="decimal"
            autoFocus={person !== undefined || isEditing}
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value)
              if (error) setError(null)
            }}
            placeholder="0.00"
            aria-label="Amount"
            className="tabular w-full rounded-xl border border-line bg-surface px-3 py-4 text-3xl font-semibold text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
          />

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Date</label>
            <DateField
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              Category <span className="text-faint">(optional)</span>
            </label>
            <CategoryPicker
              categories={categories ?? []}
              value={categoryId}
              onChange={(id) => setCategoryId((current) => (current === id ? null : id))}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {missingQuickCategories.map((quick) => (
                <button
                  key={quick.name}
                  type="button"
                  onClick={() => addCategory(quick.name, quick.icon, quick.color)}
                  className="flex min-h-9 items-center gap-1 rounded-full border border-dashed border-line px-3 text-xs font-medium text-muted active:bg-pressed"
                >
                  <Plus size={12} />
                  {quick.name}
                </button>
              ))}
              {newCategoryName === null ? (
                <button
                  type="button"
                  onClick={() => setNewCategoryName('')}
                  className="flex min-h-9 items-center gap-1 rounded-full border border-dashed border-line px-3 text-xs font-medium text-muted active:bg-pressed"
                >
                  <Plus size={12} />
                  New category
                </button>
              ) : (
                <div className="flex w-full items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={newCategoryName}
                    onChange={(event) => setNewCategoryName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        void addCategory(newCategoryName)
                      }
                    }}
                    placeholder="Category name"
                    className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void addCategory(newCategoryName)}
                    className="min-h-11 rounded-xl border border-line px-4 text-sm font-medium text-muted active:bg-pressed"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
            <p className="mt-1.5 text-xs text-faint">
              Just a label, like Lending or Borrowing — it never counts as spending. Tap again to clear.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              Account <span className="text-faint">(optional)</span>
            </label>
            <AccountPicker
              accounts={pickableAccounts}
              value={accountId}
              onChange={(id) => setAccountId((current) => (current === id ? null : id))}
            />
            <p className="mt-1.5 text-xs text-faint">
              {chosenAccount
                ? `${direction === 'gave' ? 'Comes out of' : 'Goes into'} ${chosenAccount.name}, so its balance stays right. Tap again to unlink.`
                : "Not linked to an account, so no balance changes. Pick one if the money moved through it."}
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              Note <span className="text-faint">(optional)</span>
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="What was it for?"
              className="w-full resize-none rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          {!isEditing && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">
                Remind me on <span className="text-faint">(optional)</span>
              </label>
              <DateField
 clearable
                value={remindOn}
                min={todayKey()}
                onChange={(event) => setRemindOn(event.target.value)}
              />
              <p className="mt-1.5 text-xs text-faint">
                {Capacitor.isNativePlatform()
                  ? "You'll get a notification at 9 AM that day, and it shows on Home until it's settled."
                  : "It shows on Home when the day comes. Phone notifications work in the Android app."}
              </p>
            </div>
          )}

          {error && <p className="text-xs text-danger">{error}</p>}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {isEditing ? 'Save changes' : 'Save'}
          </button>

          {isEditing && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isSaving}
              className="w-full rounded-xl border border-danger/30 bg-danger/10 py-3 text-sm font-medium text-danger transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
