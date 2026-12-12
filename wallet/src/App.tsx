import { useCallback, useEffect, useState } from 'react'
import { Routes, Route, Navigate, useLocation, type Location } from 'react-router-dom'
import { BottomNav } from './app/BottomNav'
import { AddFab } from './app/AddFab'
import { PwaUpdatePrompt } from './app/PwaUpdatePrompt'
import { RecurringReconcileToast } from './app/RecurringReconcileToast'
import { LockScreen } from './app/LockScreen'
import { GlobalNotice } from './app/GlobalNotice'
import { useAppLock } from './hooks/useAppLock'
import { useDeepLinks } from './hooks/useDeepLinks'
import { useBillReminderSync } from './features/recurring/hooks/useBillReminderSync'
import { DashboardPage } from './features/dashboard/pages/DashboardPage'
import { ExpensesPage } from './features/expenses/pages/ExpensesPage'
import { SearchPage } from './features/expenses/pages/SearchPage'
import { AddEditExpensePage } from './features/expenses/pages/AddEditExpensePage'
import { BudgetsPage } from './features/budgets/pages/BudgetsPage'
import { RecurringPage } from './features/recurring/pages/RecurringPage'
import { AccountCenterPage } from './features/settings/pages/AccountCenterPage'
import { AccountsPage } from './features/accounts/pages/AccountsPage'
import { CategoriesPage } from './features/categories/pages/CategoriesPage'
import { PassiveIncomePage } from './features/passiveIncome/pages/PassiveIncomePage'
import { DebtsPage } from './features/debts/pages/DebtsPage'
import { ImportStatementPage } from './features/import/pages/ImportStatementPage'
import { seedDefaults } from './db/seed'
import { usePreferences } from './features/accounts/hooks/useAccounts'
import { DEFAULT_CURRENCY, isCurrencyCode, setDisplayCurrency } from './lib/currency'
import { reconcileOnce, type ReconcileSummary } from './features/recurring/lib/reconcile'

function App() {
  const location = useLocation()
  const backgroundLocation = (location.state as { backgroundLocation?: Location } | null)
    ?.backgroundLocation

  const [reconcileSummary, setReconcileSummary] = useState<ReconcileSummary | null>(null)
  const dismissReconcileToast = useCallback(() => setReconcileSummary(null), [])
  const { isLocked, unlock } = useAppLock()
  useDeepLinks()
  useBillReminderSync()

  // Set before any child renders, so every formatMinor below uses it.
  const preferences = usePreferences()
  const currency = isCurrencyCode(preferences?.currency) ? preferences.currency : DEFAULT_CURRENCY
  setDisplayCurrency(currency)

  useEffect(() => {
    let isActive = true

    seedDefaults().catch((error) => {
      console.error('Could not seed defaults:', error)
    })

    // No server exists to log recurring expenses on a schedule, so every app
    // open catches up whatever fell due while it was closed.
    reconcileOnce()
      .then((summary) => {
        if (isActive && summary.totalLogged > 0) setReconcileSummary(summary)
      })
      .catch((error) => {
        console.error('Could not reconcile recurring expenses:', error)
      })

    return () => {
      isActive = false
    }
  }, [])

  // Rendered instead of everything else — the routes never mount behind it,
  // so a locked session can't leak a balance through a background query.
  if (isLocked) {
    return <LockScreen onUnlock={unlock} />
  }

  return (
    // Keyed on the currency so a change re-renders every formatted amount,
    // including any a child cached — rare enough that a remount is fine.
    <div key={currency} className="mx-auto min-h-screen max-w-md pb-24">
      <Routes location={backgroundLocation ?? location}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/expenses" element={<ExpensesPage />} />
        <Route path="/expenses/search" element={<SearchPage />} />
        <Route path="/budgets" element={<BudgetsPage />} />
        <Route path="/recurring" element={<RecurringPage />} />
        <Route path="/account" element={<AccountCenterPage />} />
        <Route path="/account/categories" element={<CategoriesPage />} />
        <Route path="/accounts" element={<AccountsPage />} />
        <Route path="/passive-income" element={<PassiveIncomePage />} />
        <Route path="/debts" element={<DebtsPage />} />
        <Route path="/import" element={<ImportStatementPage />} />
        {/* The Settings tab became the Account hub — keep old links working. */}
        <Route path="/settings" element={<Navigate to="/account" replace />} />
        <Route path="/settings/categories" element={<Navigate to="/account/categories" replace />} />
        {/* Fallback for a direct visit/refresh with no backgroundLocation state
            (e.g. reload while the sheet is open) — same component renders its
            own full-screen overlay chrome either way. */}
        <Route path="/expenses/new" element={<AddEditExpensePage />} />
        <Route path="/expenses/:id/edit" element={<AddEditExpensePage />} />
      </Routes>

      <BottomNav />
      <AddFab />
      {/* The APK build ships its assets natively — no service worker, so
          nothing can ever need refreshing. */}
      {import.meta.env.VITE_NATIVE !== '1' && <PwaUpdatePrompt />}

      <GlobalNotice />

      {reconcileSummary && (
        <RecurringReconcileToast summary={reconcileSummary} onDismiss={dismissReconcileToast} />
      )}

      {backgroundLocation && (
        <Routes>
          <Route path="/expenses/new" element={<AddEditExpensePage />} />
          <Route path="/expenses/:id/edit" element={<AddEditExpensePage />} />
        </Routes>
      )}
    </div>
  )
}

export default App
