import { useMemo, useRef, useState } from 'react'
import { Mic, Send } from 'lucide-react'
import clsx from 'clsx'
import { Card } from '../../../components/ui/Card'
import { createExpense, deleteExpense } from '../../../db/repositories/expenses'
import { confirmHaptic } from '../../../lib/haptics'
import { formatMinor } from '../../../lib/currency'
import { formatShortDate } from '../../../lib/dates'
import { showNotice } from '../../../lib/notice'
import { paymentModeLabel } from '../../../lib/paymentModes'
import { useCategories } from '../../categories/hooks/useCategories'
import { usePreferences } from '../../accounts/hooks/useAccounts'
import { checkBudgetAfterSave } from '../../budgets/lib/budgetAlert'
import { fallbackCategoryId, guessCategoryId } from '../../import/lib/categorize'
import { parseQuickExpense } from '../lib/quickParse'

interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>
}
interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  onresult: ((event: SpeechResultEvent) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
}

function createRecognizer(): SpeechRecognitionLike | null {
  const ctor = (window as unknown as Record<string, unknown>).SpeechRecognition ??
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition
  return typeof ctor === 'function' ? new (ctor as new () => SpeechRecognitionLike)() : null
}

/** Type (or dictate) "200 chai" and it's logged: amount, note, date, payment mode and category worked out for you. */
export function QuickTextAdd() {
  const categories = useCategories()
  const preferences = usePreferences()
  const [text, setText] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const canListen = useMemo(() => createRecognizer() !== null, [])
  const inputRef = useRef<HTMLInputElement>(null)

  const parsed = useMemo(() => parseQuickExpense(text), [text])
  const categoryId = useMemo(
    () => (parsed && categories ? (guessCategoryId(parsed.note, categories) ?? fallbackCategoryId(categories)) : null),
    [parsed, categories],
  )
  const category = categories?.find((candidate) => candidate.id === categoryId)

  function listen() {
    const recognizer = createRecognizer()
    if (!recognizer) return
    recognizer.lang = 'en-IN'
    recognizer.interimResults = false
    recognizer.onresult = (event) => {
      const heard = event.results[0]?.[0]?.transcript
      if (heard) setText(heard)
    }
    recognizer.onend = () => setIsListening(false)
    recognizer.onerror = () => setIsListening(false)
    setIsListening(true)
    recognizer.start()
  }

  async function handleAdd() {
    if (!parsed || categoryId === null || isSaving) return
    setIsSaving(true)
    try {
      const newId = await createExpense({
        amountMinor: parsed.amountMinor,
        date: parsed.date,
        categoryId,
        accountId: preferences?.defaultAccountId ?? null,
        paymentMode: parsed.paymentMode,
        tags: [],
        notes: parsed.note,
        recurringRuleId: null,
        isRecurringInstance: false,
      })
      confirmHaptic()
      setText('')
      const warning = await checkBudgetAfterSave(parsed.date, categoryId).catch(() => null)
      showNotice({
        message: warning ?? `${parsed.note || category?.name || 'Expense'} · ${formatMinor(parsed.amountMinor)} added`,
        tone: warning ? 'warning' : undefined,
        action: {
          label: 'Undo',
          run: () => {
            deleteExpense(newId).catch(() => showNotice({ message: 'Could not undo that expense.', tone: 'warning' }))
          },
        },
      })
    } catch {
      showNotice({ message: 'Could not add that expense. Try again.', tone: 'warning' })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Card className="space-y-2 !p-3">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void handleAdd()
        }}
        className="flex items-center gap-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder='Quick add: "200 chai"'
          aria-label="Quick add an expense"
          enterKeyHint="send"
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
        />
        {canListen && (
          <button
            type="button"
            onClick={listen}
            aria-label="Speak an expense"
            className={clsx(
              'flex min-h-11 min-w-11 items-center justify-center rounded-full bg-elevated text-accent-ink active:bg-pressed',
              isListening && 'animate-pulse bg-danger/15 text-danger',
            )}
          >
            <Mic size={18} />
          </button>
        )}
        <button
          type="submit"
          disabled={!parsed || categoryId === null || isSaving}
          aria-label="Add expense"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-gradient-to-br from-accent-from to-accent-to text-on-accent disabled:opacity-40"
        >
          <Send size={17} />
        </button>
      </form>

      {parsed && (
        <p className="tabular px-1 text-xs text-subtle">
          {formatMinor(parsed.amountMinor)} · {category?.name ?? '…'} · {formatShortDate(parsed.date)}
          {parsed.paymentMode ? ` · ${paymentModeLabel(parsed.paymentMode)}` : ''}
          {parsed.note ? ` · ${parsed.note}` : ''}
        </p>
      )}
    </Card>
  )
}
