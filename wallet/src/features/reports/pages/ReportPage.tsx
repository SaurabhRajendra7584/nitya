import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, FileDown } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { format } from 'date-fns'
import { formatMonthLabel } from '../../../lib/dates'
import { shareOrDownloadFile } from '../../../lib/shareFile'
import { showNotice } from '../../../lib/notice'
import { useMonthParam } from '../../../hooks/useMonthParam'
import { useMaxNavigableMonth } from '../../../hooks/useMaxNavigableMonth'
import { MonthSwitcher } from '../../dashboard/components/MonthSwitcher'
import { useMonthlyReport } from '../hooks/useMonthlyReport'
import { renderMonthlyReportPdf } from '../lib/renderReportPdf'

export function ReportPage() {
  const [monthKey, setMonthKey] = useMonthParam()
  const maxMonthKey = useMaxNavigableMonth()
  const report = useMonthlyReport(monthKey)
  const [isExporting, setIsExporting] = useState(false)

  async function handleExport() {
    if (!report) return
    setIsExporting(true)
    try {
      const bytes = renderMonthlyReportPdf(report, format(new Date(), 'd MMM yyyy'))
      const result = await shareOrDownloadFile(`mywallet-report-${monthKey}.pdf`, bytes, 'application/pdf')
      if (result === 'downloaded') showNotice({ message: 'Report downloaded' })
    } catch {
      showNotice({ message: 'Could not create the report. Try again.', tone: 'warning' })
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="space-y-4 px-4 pt-6">
      <div className="flex items-center gap-3">
        <Link
          to="/account"
          aria-label="Back to Account"
          className="-ml-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-lg font-medium tracking-tight">Monthly report</h1>
      </div>

      <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} maxMonthKey={maxMonthKey} />

      {report === undefined ? (
        <Card className="h-40 animate-pulse bg-skeleton" />
      ) : report.expenseCount === 0 ? (
        <Card className="text-sm text-subtle">No expenses in {formatMonthLabel(monthKey)} yet.</Card>
      ) : (
        <>
          <Card className="space-y-2">
            <p className="text-xs text-faint">Total spent</p>
            <p className="tabular text-3xl font-semibold">{formatMinor(report.totalMinor)}</p>
            <p className="text-xs text-subtle">
              {report.changePercent === null
                ? 'No data for last month to compare with.'
                : `${report.changePercent > 0 ? '▲' : report.changePercent < 0 ? '▼' : '='} ${Math.abs(report.changePercent)}% vs last month (${formatMinor(report.previousTotalMinor)})`}
            </p>
            <p className="text-xs text-faint">
              {report.expenseCount} expenses · {formatMinor(report.dailyAverageMinor)} a day
              {report.savingsRatePercent !== null && ` · saved ${report.savingsRatePercent}% of income`}
            </p>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-sm font-medium">By category</h2>
            {report.categories.map((row) => {
              const delta = row.totalMinor - row.previousMinor
              return (
                <div key={row.name}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">{row.name}</span>
                    <span className="tabular shrink-0">
                      {formatMinor(row.totalMinor)} <span className="text-xs text-faint">{row.sharePercent}%</span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-line-soft">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-accent-from to-accent-to"
                      style={{ width: `${row.sharePercent}%` }}
                    />
                  </div>
                  {report.previousTotalMinor > 0 && delta !== 0 && (
                    <p className={delta > 0 ? 'mt-0.5 text-xs text-warn' : 'mt-0.5 text-xs text-safe'}>
                      {delta > 0 ? '+' : '-'} {formatMinor(Math.abs(delta))} vs last month
                    </p>
                  )}
                </div>
              )
            })}
          </Card>

          {report.topExpenses.length > 0 && (
            <Card className="space-y-2">
              <h2 className="text-sm font-medium">Largest expenses</h2>
              {report.topExpenses.map((expense, index) => (
                <div key={index} className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">{expense.label}</span>
                  <span className="tabular shrink-0 font-medium">{formatMinor(expense.amountMinor)}</span>
                </div>
              ))}
            </Card>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <FileDown size={18} />
            {isExporting ? 'Creating PDF…' : 'Share / save as PDF'}
          </button>
        </>
      )}
    </div>
  )
}
