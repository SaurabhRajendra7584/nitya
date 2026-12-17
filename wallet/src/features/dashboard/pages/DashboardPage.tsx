import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { formatMonthLabel, monthKeyOf, todayKey } from '../../../lib/dates'
import { useMonthParam } from '../../../hooks/useMonthParam'
import { useMaxNavigableMonth } from '../../../hooks/useMaxNavigableMonth'
import { useExpensesForMonth } from '../../expenses/hooks/useExpensesForMonth'
import { useCategories } from '../../categories/hooks/useCategories'
import { useMonthlyTrend } from '../hooks/useMonthlyTrend'
import { useMonthlyIncome } from '../../income/hooks/useMonthlyIncome'
import { usePassiveIncomeTotal } from '../../passiveIncome/hooks/usePassiveIncome'
import { useDebtTotals } from '../../debts/hooks/useDebts'
import { usePeopleSummaries } from '../../people/hooks/usePeople'
import { PeopleHomeCard } from '../../people/components/PeopleHomeCard'
import { QuickTextAdd } from '../../quickadd/components/QuickTextAdd'
import { ForecastCard } from '../components/ForecastCard'
import { projectMonthEnd } from '../lib/forecast'
import { MonthSwitcher } from '../components/MonthSwitcher'
import { DebtsSummaryCard } from '../components/DebtsSummaryCard'
import { CategoryDonutChart } from '../components/CategoryDonutChart'
import { TrendChart } from '../components/TrendChart'
import { StatsGrid } from '../components/StatsGrid'
import { IncomeRow } from '../components/IncomeRow'
import { IncomeSheet } from '../../income/components/IncomeSheet'
import { QuickAddRow } from '../../expenses/components/QuickAddRow'
import { PaymentModeCard } from '../components/PaymentModeCard'
import { CashInHandCard } from '../components/CashInHandCard'
import { sumByCategory, sumByPaymentMode, topExpenses, dailyAverageMinor, remainingBalanceMinor, savingsRatePercent } from '../lib/aggregate'
import { ExpenseRow } from '../../expenses/components/ExpenseRow'
import { useOverallBudget } from '../../budgets/hooks/useOverallBudget'
import { BudgetProgressBar } from '../../budgets/components/BudgetProgressBar'
import { BudgetFormSheet } from '../../budgets/components/BudgetFormSheet'
import { setOverallBudget, clearOverallBudget } from '../../../db/repositories/budgets'
import type { Category } from '../../../types'

export function DashboardPage() {
  const [monthKey, setMonthKey] = useMonthParam()
  const maxMonthKey = useMaxNavigableMonth()
  const [isEditingIncome, setIsEditingIncome] = useState(false)
  const [isEditingBudget, setIsEditingBudget] = useState(false)
  const expenses = useExpensesForMonth(monthKey)
  const categories = useCategories()
  const trend = useMonthlyTrend(monthKey)
  const income = useMonthlyIncome(monthKey)
  const passiveIncomeMinor = usePassiveIncomeTotal(monthKey)
  const debtTotals = useDebtTotals()
  const peopleSummaries = usePeopleSummaries()
  const overallBudget = useOverallBudget()

  const categoriesById = useMemo(() => {
    const map = new Map<number, Category>()
    for (const category of categories ?? []) {
      map.set(category.id, category)
    }
    return map
  }, [categories])

  const isLoading =
    expenses === undefined ||
    categories === undefined ||
    trend === undefined ||
    income === undefined ||
    passiveIncomeMinor === undefined ||
    overallBudget === undefined

  if (isLoading) {
    return (
      <div className="space-y-4 px-4 pt-6">
        <h1 className="text-lg font-medium tracking-tight">Home</h1>
        <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} maxMonthKey={maxMonthKey} />
        <Card className="h-11 animate-pulse bg-skeleton" />
        <Card className="h-16 animate-pulse bg-skeleton" />
        <Card className="h-32 animate-pulse bg-skeleton" />
        <Card className="h-20 animate-pulse bg-skeleton" />
        <Card className="h-56 animate-pulse bg-skeleton" />
        <Card className="h-48 animate-pulse bg-skeleton" />
      </div>
    )
  }

  const monthTotalMinor = expenses.reduce((sum, expense) => sum + expense.amountMinor, 0)
  const categoryTotals = sumByCategory(expenses, categories)
  const top = topExpenses(expenses, 5)

  const incomeMinor = (income?.amountMinor ?? 0) + (passiveIncomeMinor ?? 0)
  const highestCategory = categoryTotals[0]
  const projectedMinor = projectMonthEnd(monthTotalMinor, monthKey, todayKey())

  return (
    <div className="stagger-children space-y-4 px-4 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-medium tracking-tight">Home</h1>
        <Link
          to="/calendar"
          aria-label="Open calendar"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-elevated text-accent-ink active:bg-pressed"
        >
          <CalendarDays size={20} />
        </Link>
      </div>

      <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} maxMonthKey={maxMonthKey} />

      <IncomeRow
        monthKey={monthKey}
        income={income}
        passiveIncomeMinor={passiveIncomeMinor}
        onEdit={() => setIsEditingIncome(true)}
      />

      <DebtsSummaryCard totals={debtTotals} />

      <PeopleHomeCard summaries={peopleSummaries} />

      <QuickTextAdd />

      <QuickAddRow categoriesById={categoriesById} />

      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent-from to-accent-to p-5 text-on-accent shadow-lg shadow-accent-from/25">
        <div className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
        <p className="relative text-sm font-medium opacity-90">
          {monthKey === monthKeyOf(todayKey()) ? 'Spent this month' : `Spent in ${formatMonthLabel(monthKey)}`}
        </p>
        <p className="tabular relative mt-1 text-4xl font-bold tracking-tight">{formatMinor(monthTotalMinor)}</p>
        {incomeMinor > 0 && (
          <p className="tabular relative mt-2 text-xs opacity-90">
            of {formatMinor(incomeMinor)} income · {Math.min(100, Math.round((monthTotalMinor / incomeMinor) * 100))}% used
          </p>
        )}
      </div>

      <StatsGrid
        remainingBalanceMinor={remainingBalanceMinor(incomeMinor, monthTotalMinor)}
        savingsRatePercent={savingsRatePercent(incomeMinor, monthTotalMinor)}
        dailyAverageMinor={dailyAverageMinor(monthTotalMinor, monthKey)}
        highestCategory={highestCategory}
      />

      {projectedMinor !== null && (
        <ForecastCard projectedMinor={projectedMinor} budgetMinor={overallBudget?.amountMinor ?? null} incomeMinor={incomeMinor} />
      )}

      <BudgetProgressBar
        label="Budget"
        spentMinor={monthTotalMinor}
        budgetMinor={overallBudget?.amountMinor ?? null}
        onEdit={() => setIsEditingBudget(true)}
      />

      <CategoryDonutChart totals={categoryTotals} />

      <PaymentModeCard totals={sumByPaymentMode(expenses)} />

      <CashInHandCard expenses={expenses} monthKey={monthKey} />

      <TrendChart data={trend} />

      {top.length > 0 && (
        <div className="space-y-1">
          <p className="px-1 text-xs font-medium text-faint">Top expenses</p>
          <Card className="!py-0 divide-y divide-line-soft">
            {top.map((expense) => (
              <ExpenseRow
                key={expense.id}
                expense={expense}
                category={categoriesById.get(expense.categoryId)}
              />
            ))}
          </Card>
        </div>
      )}

      {isEditingIncome && (
        <IncomeSheet
          key={monthKey}
          monthKey={monthKey}
          currentAmountMinor={income?.amountMinor ?? null}
          currentAccountId={income?.accountId ?? null}
          onClose={() => setIsEditingIncome(false)}
        />
      )}

      {isEditingBudget && (
        <BudgetFormSheet
          key={monthKey}
          title="Overall budget"
          currentAmountMinor={overallBudget?.amountMinor ?? null}
          onSave={(amt) => setOverallBudget(amt)}
          onClear={() => clearOverallBudget()}
          onClose={() => setIsEditingBudget(false)}
        />
      )}
    </div>
  )
}
