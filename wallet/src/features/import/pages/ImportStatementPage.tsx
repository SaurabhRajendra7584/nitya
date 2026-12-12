import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, FileText, Search, Upload, X } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { Toast } from '../../../components/ui/Toast'
import { ProgressBar } from '../../../components/ui/ProgressBar'
import { useCategories } from '../../categories/hooks/useCategories'
import { useActiveAccounts, usePreferences } from '../../accounts/hooks/useAccounts'
import { AccountPicker } from '../../accounts/components/AccountPicker'
import { CategoryPicker } from '../../categories/components/CategoryPicker'
import { listAllExpenses } from '../../../db/repositories/expenses'
import { listRecurringRules } from '../../../db/repositories/recurring'
import { confirmHaptic } from '../../../lib/haptics'
import { parseBankCsv } from '../lib/parseBankCsv'
import { parseBankPdf } from '../lib/parseBankPdf'
import { pickStatementFile } from '../lib/pickStatementFile'
import { buildReviewRows, type ReviewRow } from '../lib/reviewRows'
import { findLikelyDuplicates } from '../lib/findDuplicates'
import { commitImport, type ImportSummary } from '../lib/commitImport'
import { describeImportPeriod } from '../lib/describePeriod'
import { withMinDuration } from '../lib/withMinDuration'
import { findRecurringCandidates, type RecurringCandidate } from '../lib/recurringSuggestions'
import { ImportPreviewRow } from '../components/ImportPreviewRow'
import { ImportSuccessModal } from '../components/ImportSuccessModal'
import { RecurringSuggestionSheet } from '../components/RecurringSuggestionSheet'

// A small CSV parses, or a handful of rows commit, in a few milliseconds —
// too fast for the loading animation around either step to ever be seen.
const MIN_PARSE_MS = 700
const MIN_IMPORT_MS = 500

type Stage =
  | { name: 'idle' }
  | { name: 'parsing' }
  | { name: 'error'; message: string }
  | { name: 'review'; rows: ReviewRow[]; skippedCount: number; fileName: string }
  | { name: 'importing' }

interface ParsedSuccess {
  period: string
  detail: string
}

export function ImportStatementPage() {
  const navigate = useNavigate()
  const categories = useCategories()
  const accounts = useActiveAccounts()
  const preferences = usePreferences()

  const [stage, setStage] = useState<Stage>({ name: 'idle' })
  const [accountId, setAccountId] = useState<number | null>(null)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [reviewQuery, setReviewQuery] = useState('')
  const [recurringCandidates, setRecurringCandidates] = useState<RecurringCandidate[] | null>(null)
  // Shown as a modal over the review screen right after a file parses
  // successfully — cleared (revealing the review table underneath, already
  // rendered) once the user taps Continue.
  const [parsedSuccess, setParsedSuccess] = useState<ParsedSuccess | null>(null)

  const resolvedAccountId =
    accountId ??
    accounts?.find((account) => account.id === preferences?.defaultAccountId)?.id ??
    accounts?.[0]?.id ??
    null

  const totals = useMemo(() => {
    if (stage.name !== 'review') return null
    const included = stage.rows.filter((row) => row.include)
    return {
      expenseCount: included.filter((row) => row.direction === 'debit').length,
      creditCount: included.filter((row) => row.direction === 'credit').length,
    }
  }, [stage])

  const visibleRows = useMemo(() => {
    if (stage.name !== 'review') return []
    const query = reviewQuery.trim().toLowerCase()
    if (!query) return stage.rows
    return stage.rows.filter((row) => row.description.toLowerCase().includes(query))
  }, [stage, reviewQuery])

  const hasReviewSearch = reviewQuery.trim().length > 0
  const visibleDebitCount = visibleRows.filter((row) => row.direction === 'debit').length

  async function handleChooseFile() {
    let file: File | null
    try {
      file = await pickStatementFile()
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      setStage({ name: 'error', message: `Couldn't open the file picker: ${reason}` })
      return
    }

    if (file) await handleFile(file)
  }

  async function handleFile(file: File) {
    setParsedSuccess(null)
    setReviewQuery('')
    setRecurringCandidates(null)

    // `accept` on the input is deliberately permissive (Android's own file
    // pickers are unreliable about MIME types), so the real CSV/PDF check
    // happens here, on the file's name, with a clear message instead of a
    // confusing parse failure if something else got picked.
    const nameLower = file.name.toLowerCase()
    const isPdf = file.type === 'application/pdf' || nameLower.endsWith('.pdf')
    const isCsv = file.type === 'text/csv' || nameLower.endsWith('.csv')

    if (!isPdf && !isCsv) {
      setStage({
        name: 'error',
        message: `"${file.name}" doesn't look like a CSV or PDF file. Choose your bank statement export instead.`,
      })
      return
    }

    setStage({ name: 'parsing' })

    // Anything unexpected here (a PDF worker that fails to start in this
    // WebView, a malformed file tripping up the parser) must not leave the
    // screen stuck on the loading card forever with nothing to explain why
    // — that reads as "nothing happens" even though something did.
    try {
      const parsePromise = isPdf ? parseBankPdf(file) : file.text().then(parseBankCsv)
      const result = await withMinDuration(parsePromise, MIN_PARSE_MS)

      if ('error' in result) {
        setStage({ name: 'error', message: result.error })
        return
      }

      if (result.rows.length === 0) {
        setStage({ name: 'error', message: 'No transactions could be read from this file.' })
        return
      }

      // A failed lookup only costs the hint, never the import itself.
      const duplicateFlags = await findLikelyDuplicates(result.rows).catch(() => [])
      const duplicateCount = duplicateFlags.filter(Boolean).length

      setStage({
        name: 'review',
        rows: buildReviewRows(result.rows, categories ?? [], duplicateFlags),
        skippedCount: result.skippedCount,
        fileName: file.name,
      })

      const period = describeImportPeriod(result.rows.map((row) => row.date))
      const detail = [
        `${result.rows.length} transaction(s) found`,
        result.skippedCount > 0 ? `${result.skippedCount} line(s) skipped` : null,
        duplicateCount > 0 ? `${duplicateCount} already recorded (unticked)` : null,
      ]
        .filter(Boolean)
        .join(' · ')
      setParsedSuccess({ period, detail })
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      setStage({
        name: 'error',
        message: `Couldn't read "${file.name}": ${reason}. Try the other file type (CSV usually works best) or a different export from your bank.`,
      })
    }
  }

  function updateRow(next: ReviewRow) {
    if (stage.name !== 'review') return
    setStage({ ...stage, rows: stage.rows.map((row) => (row.key === next.key ? next : row)) })
  }

  /** Applies one category to every currently-visible (search-matched) debit row at once. */
  function applyBulkCategory(categoryId: number) {
    if (stage.name !== 'review') return
    const visibleKeys = new Set(visibleRows.map((row) => row.key))
    setStage({
      ...stage,
      rows: stage.rows.map((row) =>
        row.direction === 'debit' && visibleKeys.has(row.key) ? { ...row, categoryId } : row,
      ),
    })
  }

  async function handleImport() {
    if (stage.name !== 'review') return
    const importedRows = stage.rows
    setStage({ name: 'importing' })

    try {
      const result = await withMinDuration(commitImport(importedRows, resolvedAccountId), MIN_IMPORT_MS)
      confirmHaptic()
      setSummary(result)
      setStage({ name: 'idle' })

      // Checked after the commit (not before) so this import's own rows are
      // already in history and count toward "seen in N months".
      const debitNotes = importedRows
        .filter((row) => row.include && row.direction === 'debit')
        .map((row) => row.description)

      if (debitNotes.length > 0) {
        const [allExpenses, rules] = await Promise.all([listAllExpenses(), listRecurringRules()])
        const candidates = findRecurringCandidates(allExpenses, debitNotes, rules)
        if (candidates.length > 0) setRecurringCandidates(candidates)
      }
    } catch {
      setStage({ name: 'error', message: 'Something went wrong while importing. Nothing further was changed.' })
    }
  }

  return (
    <div className="space-y-4 px-4 pt-6 pb-10">
      <div className="flex items-center gap-2">
        <button
          onClick={() => navigate(-1)}
          aria-label="Back"
          className="-ml-2 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <ChevronLeft size={20} />
        </button>
        <h1 className="text-lg font-medium tracking-tight">Import bank statement</h1>
      </div>

      {(stage.name === 'idle' || stage.name === 'error') && (
        <>
          <Card className="space-y-3 text-center">
            <Upload size={28} className="mx-auto text-accent-ink" />
            <div>
              <p className="text-sm font-medium">Upload a CSV or PDF statement</p>
              <p className="mt-1 text-xs text-faint">
                Dates, remarks and amounts are read automatically, and each one is
                auto-categorised from its remark — you review everything before anything is
                saved.
              </p>
            </div>
            <button
              type="button"
              onClick={handleChooseFile}
              className="mx-auto flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-br from-accent-from to-accent-to px-5 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
            >
              <FileText size={16} />
              Choose file
            </button>
          </Card>

          <p className="px-1 text-xs text-faint">
            A blank remark is filed under "Other" so nothing is left uncategorised.
          </p>

          {stage.name === 'error' && (
            <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
              {stage.message}
            </p>
          )}
        </>
      )}

      {stage.name === 'parsing' && (
        <Card>
          <ProgressBar label="Reading your statement…" />
        </Card>
      )}

      {stage.name === 'review' && totals && (
        <>
          <Card className="space-y-3">
            <p className="truncate text-xs text-faint">{stage.fileName}</p>
            <div className="flex items-center justify-between text-sm">
              <span className="text-danger">{totals.expenseCount} expense(s)</span>
              <span className="text-safe">{totals.creditCount} credit(s)</span>
            </div>
            {stage.rows.some((row) => row.isLikelyDuplicate) && (
              <p className="text-xs text-warn">
                {stage.rows.filter((row) => row.isLikelyDuplicate).length} transaction(s) match an
                entry already in the app (same date and amount) and were unticked. Tick any that are
                genuinely new.
              </p>
            )}
            {stage.skippedCount > 0 && (
              <p className="text-xs text-faint">
                {stage.skippedCount} line(s) couldn't be read and were left out.
              </p>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-subtle">Into account</label>
              <AccountPicker
                accounts={accounts ?? []}
                value={resolvedAccountId}
                onChange={setAccountId}
              />
            </div>
          </Card>

          {stage.rows.length > 8 && (
            <div className="relative">
              <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={reviewQuery}
                onChange={(event) => setReviewQuery(event.target.value)}
                placeholder="Search remarks to fix several at once"
                className="w-full rounded-xl border border-line bg-surface py-2.5 pr-9 pl-9 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
              />
              {reviewQuery && (
                <button
                  type="button"
                  onClick={() => setReviewQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center text-faint"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          )}

          {hasReviewSearch && visibleDebitCount > 0 && (
            <Card className="space-y-2">
              <p className="text-xs font-medium text-subtle">
                Set category for {visibleDebitCount} shown expense{visibleDebitCount === 1 ? '' : 's'}
              </p>
              <div className="scrollbar-none flex gap-2 overflow-x-auto">
                <CategoryPicker categories={categories ?? []} value={null} onChange={applyBulkCategory} />
              </div>
            </Card>
          )}

          <Card className="!py-0 divide-y divide-line-soft">
            {visibleRows.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-faint">
                Nothing matches "{reviewQuery}".
              </p>
            ) : (
              visibleRows.map((row) => (
                <ImportPreviewRow
                  key={row.key}
                  row={row}
                  categories={categories ?? []}
                  onChange={updateRow}
                />
              ))
            )}
          </Card>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStage({ name: 'idle' })}
              className="min-h-11 flex-1 rounded-xl border border-line text-sm font-medium text-muted active:bg-pressed"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImport}
              className="min-h-11 flex-[2] rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
            >
              Import {totals.expenseCount + totals.creditCount} transaction(s)
            </button>
          </div>
        </>
      )}

      {stage.name === 'importing' && (
        <Card>
          <ProgressBar label="Saving your transactions…" />
        </Card>
      )}

      {summary && (
        <Toast
          message={`Imported ${summary.expenseCount} expense(s), ${summary.passiveIncomeCount} passive income entry(ies), ${summary.salaryCreditCount} salary credit(s).`}
          onDismiss={() => setSummary(null)}
        />
      )}

      {parsedSuccess && (
        <ImportSuccessModal
          period={parsedSuccess.period}
          detail={parsedSuccess.detail}
          onContinue={() => setParsedSuccess(null)}
        />
      )}

      {recurringCandidates && (
        <RecurringSuggestionSheet
          candidates={recurringCandidates}
          accountId={resolvedAccountId}
          onClose={() => setRecurringCandidates(null)}
        />
      )}
    </div>
  )
}
