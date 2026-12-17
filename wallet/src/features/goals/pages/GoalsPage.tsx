import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, MinusCircle, Pencil, PlusCircle, Target, X } from 'lucide-react'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { Card } from '../../../components/ui/Card'
import { DateField } from '../../../components/ui/DateField'
import { addToGoal, createGoal, deleteGoal, listGoals, restoreGoal, updateGoal } from '../../../db/repositories/goals'
import { formatMinor, parseAmount, toEditableAmount, toMinor } from '../../../lib/currency'
import { formatShortDate, todayKey } from '../../../lib/dates'
import { confirmHaptic } from '../../../lib/haptics'
import { showNotice } from '../../../lib/notice'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import type { Goal } from '../../../types'

type Sheet = { kind: 'form'; goal?: Goal } | { kind: 'money'; goal: Goal; mode: 'add' | 'take' } | null

function SheetFrame({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)
  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={title}
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

const inputClass =
  'w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none'
const primaryClass =
  'w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60'

function GoalForm({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? toEditableAmount(goal.targetMinor) : '')
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const [error, setError] = useState<string | null>(null)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)

  async function save() {
    if (!name.trim()) return setError('Give the goal a name.')
    if (parseAmount(target) === null || toMinor(target) <= 0) return setError('Enter a target amount above zero.')
    try {
      const input = { name, targetMinor: toMinor(target), deadline: deadline || null }
      if (goal) await updateGoal(goal.id, input)
      else await createGoal(input)
      confirmHaptic()
      onClose()
    } catch {
      setError('Could not save this goal. Try again.')
    }
  }

  async function remove() {
    if (!goal) return
    if (!isConfirmingDelete) return setIsConfirmingDelete(true)
    const removed = await deleteGoal(goal.id)
    onClose()
    if (removed) {
      showNotice({
        message: `Deleted ${removed.name}`,
        action: { label: 'Undo', run: () => void restoreGoal(removed) },
      })
    }
  }

  return (
    <SheetFrame title={goal ? 'Edit goal' : 'New savings goal'} onClose={onClose}>
      <div className="space-y-5">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-subtle">What are you saving for?</label>
          <input autoFocus type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Goa trip, new phone" className={inputClass} />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-subtle">Target amount</label>
          <input type="text" inputMode="decimal" value={target} onChange={(event) => setTarget(event.target.value)} placeholder="0.00" className="tabular w-full rounded-xl border border-line bg-surface px-3 py-4 text-3xl font-semibold text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none" />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-subtle">
            Reach it by <span className="text-faint">(optional)</span>
          </label>
          <DateField clearable value={deadline} min={todayKey()} onChange={(event) => setDeadline(event.target.value)} placeholder="No deadline" />
        </div>
        {error && <p className="text-xs text-danger">{error}</p>}
        <button type="button" onClick={save} className={primaryClass}>Save</button>
        {goal && (
          <button type="button" onClick={remove} className="w-full rounded-xl border border-danger/30 bg-danger/10 py-3 text-sm font-medium text-danger active:scale-[0.98]">
            {isConfirmingDelete ? 'Tap again to delete' : 'Delete goal'}
          </button>
        )}
      </div>
    </SheetFrame>
  )
}

function MoneyForm({ goal, mode, onClose }: { goal: Goal; mode: 'add' | 'take'; onClose: () => void }) {
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (parseAmount(amount) === null || toMinor(amount) <= 0) return setError('Enter an amount above zero.')
    const minor = toMinor(amount)
    if (mode === 'take' && minor > goal.savedMinor) return setError(`Only ${formatMinor(goal.savedMinor)} is saved so far.`)
    await addToGoal(goal.id, mode === 'add' ? minor : -minor)
    confirmHaptic()
    onClose()
  }

  return (
    <SheetFrame title={mode === 'add' ? `Add to ${goal.name}` : `Take out of ${goal.name}`} onClose={onClose}>
      <div className="space-y-5">
        <input autoFocus type="text" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setError(null) }} placeholder="0.00" aria-label="Amount" className="tabular w-full rounded-xl border border-line bg-surface px-3 py-4 text-3xl font-semibold text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none" />
        {error && <p className="text-xs text-danger">{error}</p>}
        <button type="button" onClick={save} className={primaryClass}>{mode === 'add' ? 'Add money' : 'Take out'}</button>
      </div>
    </SheetFrame>
  )
}

export function GoalsPage() {
  const goals = useLiveQuery(() => listGoals(), [])
  const [sheet, setSheet] = useState<Sheet>(null)
  const today = todayKey()

  return (
    <div className="stagger-children space-y-4 px-4 pt-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link to="/account" aria-label="Back to Account" className="-ml-2 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed">
            <ChevronLeft size={20} />
          </Link>
          <h1 className="text-lg font-medium tracking-tight">Savings goals</h1>
        </div>
        <button type="button" onClick={() => setSheet({ kind: 'form' })} className="min-h-11 rounded-full bg-gradient-to-br from-accent-from to-accent-to px-4 text-sm font-medium text-on-accent active:scale-95">
          New goal
        </button>
      </div>

      {goals === undefined ? (
        <Card className="h-28 animate-pulse bg-skeleton" />
      ) : goals.length === 0 ? (
        <Card className="space-y-2 py-10 text-center">
          <Target size={28} className="mx-auto text-accent-ink" />
          <p className="text-sm font-medium">No goals yet</p>
          <p className="text-xs text-faint">Set a target for a trip, a gadget or an emergency fund, then add to it as you save.</p>
        </Card>
      ) : (
        goals.map((goal) => {
          const percent = Math.min(100, Math.round((goal.savedMinor / goal.targetMinor) * 100))
          const remaining = Math.max(0, goal.targetMinor - goal.savedMinor)
          const done = goal.savedMinor >= goal.targetMinor
          const daysLeft = goal.deadline ? differenceInCalendarDays(parseISO(goal.deadline), parseISO(today)) : null
          const perMonth = !done && daysLeft !== null && daysLeft > 0 ? Math.ceil(remaining / Math.max(1, daysLeft / 30)) : null

          return (
            <Card key={goal.id} className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{goal.name}</p>
                  <p className="text-xs text-faint">
                    {done
                      ? 'Goal reached 🎉'
                      : goal.deadline
                        ? daysLeft !== null && daysLeft < 0
                          ? `Deadline passed (${formatShortDate(goal.deadline)})`
                          : `By ${formatShortDate(goal.deadline)} · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`
                        : 'No deadline'}
                  </p>
                </div>
                <button type="button" onClick={() => setSheet({ kind: 'form', goal })} aria-label={`Edit ${goal.name}`} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-subtle active:bg-pressed">
                  <Pencil size={16} />
                </button>
              </div>

              <div>
                <div className="h-2.5 overflow-hidden rounded-full bg-elevated" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${goal.name} progress`}>
                  <div className={`h-full rounded-full ${done ? 'bg-safe' : 'bg-gradient-to-r from-accent-from to-accent-to'}`} style={{ width: `${percent}%` }} />
                </div>
                <div className="tabular mt-1.5 flex justify-between text-xs">
                  <span className="font-medium">{formatMinor(goal.savedMinor)}</span>
                  <span className="text-faint">{percent}% of {formatMinor(goal.targetMinor)}</span>
                </div>
                {perMonth !== null && <p className="tabular mt-1 text-xs text-subtle">Save about {formatMinor(perMonth)} a month to make it.</p>}
              </div>

              <div className="flex gap-2">
                <button type="button" onClick={() => setSheet({ kind: 'money', goal, mode: 'add' })} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-elevated text-sm font-medium active:bg-pressed">
                  <PlusCircle size={16} className="text-safe" /> Add
                </button>
                <button type="button" onClick={() => setSheet({ kind: 'money', goal, mode: 'take' })} disabled={goal.savedMinor === 0} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-elevated text-sm font-medium active:bg-pressed disabled:opacity-40">
                  <MinusCircle size={16} className="text-warn" /> Take out
                </button>
              </div>
            </Card>
          )
        })
      )}

      {sheet?.kind === 'form' && <GoalForm key={sheet.goal?.id ?? 'new'} goal={sheet.goal} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'money' && <MoneyForm goal={sheet.goal} mode={sheet.mode} onClose={() => setSheet(null)} />}
    </div>
  )
}
