import { useMemo, useState } from 'react'
import { Plus, Repeat, X } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { useCategories } from '../../categories/hooks/useCategories'
import { useRecurringRules } from '../hooks/useRecurringRules'
import { RecurringRuleRow } from '../components/RecurringRuleRow'
import { RecurringRuleFormSheet } from '../components/RecurringRuleFormSheet'
import { formatShortDate } from '../../../lib/dates'
import type { Category, RecurringRule } from '../../../types'

export function RecurringPage() {
  const rules = useRecurringRules()
  const categories = useCategories()
  const [activeSheet, setActiveSheet] = useState<'create' | RecurringRule | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const categoriesById = useMemo(() => {
    const map = new Map<number, Category>()
    for (const category of categories ?? []) {
      map.set(category.id, category)
    }
    return map
  }, [categories])

  const isLoading = rules === undefined || categories === undefined

  return (
    <div className="space-y-4 px-4 pt-6">
      <h1 className="text-lg font-medium tracking-tight">Recurring</h1>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            aria-label="Dismiss"
            className="-my-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full opacity-80 active:bg-pressed active:opacity-100"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-safe/30 bg-safe/10 px-3 py-2.5 text-sm text-safe">
          <span>{notice}</span>
          <button
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="-my-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full opacity-80 active:bg-pressed active:opacity-100"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1].map((index) => (
            <Card key={index} className="h-28 animate-pulse bg-skeleton" />
          ))}
        </div>
      ) : rules.length === 0 ? (
        <Card className="space-y-2 text-sm text-subtle">
          <Repeat size={20} className="text-accent-ink" />
          <p className="font-medium text-muted">No recurring expenses yet</p>
          <p className="text-xs text-faint">
            Add the bills you pay on a schedule — rent, subscriptions, EMIs. They&apos;re logged
            for you automatically, including any periods missed while the app was closed.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <RecurringRuleRow
              key={rule.id}
              rule={rule}
              category={categoriesById.get(rule.templateCategoryId)}
              onEdit={() => setActiveSheet(rule)}
              onError={setError}
              onLogged={(label, date) => setNotice(`Logged ${label} for ${formatShortDate(date)}.`)}
            />
          ))}
        </div>
      )}

      <button
        onClick={() => setActiveSheet('create')}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
      >
        <Plus size={18} strokeWidth={2.5} />
        Add recurring expense
      </button>

      {!isLoading && rules.length > 0 && (
        <p className="px-1 pb-2 text-xs text-faint">
          Scheduled expenses are logged when you open the app — nothing runs while it&apos;s
          closed, so open it now and then to keep the month accurate.
        </p>
      )}

      {activeSheet !== null && (
        <RecurringRuleFormSheet
          rule={activeSheet === 'create' ? undefined : activeSheet}
          onClose={() => setActiveSheet(null)}
        />
      )}
    </div>
  )
}
