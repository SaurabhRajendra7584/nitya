import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Target, CalendarDays, ChevronRight, FileText, HandCoins, PiggyBank, Tags, Upload, Users, Wallet } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { formatMinor } from '../../../lib/currency'
import { monthKeyOf, todayKey } from '../../../lib/dates'
import { savePreferences } from '../../../db/repositories/preferences'
import { APP_VERSION_CODE, APP_VERSION_NAME } from '../../../lib/appVersion'
import { useAccountBalances, usePreferences } from '../../accounts/hooks/useAccounts'
import { InstallAppCard } from '../components/InstallAppCard'
import { UpiSection } from '../components/UpiSection'
import { ThemeSection } from '../components/ThemeSection'
import { CurrencySection } from '../components/CurrencySection'
import { PaymentModesSection } from '../components/PaymentModesSection'
import { AppLockSection } from '../components/AppLockSection'
import { RemindersSection } from '../components/RemindersSection'
import { BackupSection } from '../components/BackupSection'
import { AutoBackupSection } from '../components/AutoBackupSection'

function ProfileCard() {
  const preferences = usePreferences()
  const [name, setName] = useState('')
  const [isDirty, setIsDirty] = useState(false)

  // Seed the field once preferences arrive, but never overwrite typing.
  useEffect(() => {
    if (preferences && !isDirty) setName(preferences.displayName)
  }, [preferences, isDirty])

  async function commit() {
    if (!isDirty) return
    setIsDirty(false)
    await savePreferences({ displayName: name.trim() })
  }

  return (
    <Card className="space-y-3">
      <h2 className="text-sm font-medium">Your name</h2>
      <input
        type="text"
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          setIsDirty(true)
        }}
        onBlur={commit}
        placeholder="Add your name"
        className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
      />
      <p className="text-xs text-faint">
        Used to greet you on the home screen. Stored on this device and included in backups.
      </p>
    </Card>
  )
}

function AccountsLink() {
  const summary = useAccountBalances(monthKeyOf(todayKey()))
  const activeCount = summary?.balances.filter((entry) => !entry.account.isArchived).length ?? 0

  return (
    <Link to="/accounts">
      <Card className="flex min-h-11 items-center gap-3">
        <Wallet size={18} className="shrink-0 text-accent-ink" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Accounts</p>
          <p className="text-xs text-faint">
            {summary === undefined
              ? 'Cash, bank, cards'
              : `${activeCount} account${activeCount === 1 ? '' : 's'} · ${formatMinor(summary.totalMinor)} total`}
          </p>
        </div>
        <ChevronRight size={18} className="shrink-0 text-faint" />
      </Card>
    </Link>
  )
}

export function AccountCenterPage() {
  return (
    <div className="space-y-4 px-4 pt-6">
      <h1 className="text-lg font-medium tracking-tight">Account</h1>

      <InstallAppCard />

      <ProfileCard />

      <AccountsLink />

      <Link to="/calendar">
        <Card className="flex min-h-11 items-center gap-3">
          <CalendarDays size={18} className="shrink-0 text-accent-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Calendar</p>
            <p className="text-xs text-faint">Spending by day, with bills, debts and reminders</p>
          </div>
          <ChevronRight size={18} className="shrink-0 text-faint" />
        </Card>
      </Link>

      <Link to="/goals">
        <Card className="flex min-h-11 items-center gap-3">
          <Target size={18} className="shrink-0 text-accent-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Savings goals</p>
            <p className="text-xs text-faint">Save towards a trip, a phone or an emergency fund</p>
          </div>
          <ChevronRight size={18} className="shrink-0 text-faint" />
        </Card>
      </Link>

      <Link to="/account/categories">
        <Card className="flex min-h-11 items-center gap-3">
          <Tags size={18} className="shrink-0 text-accent-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Categories</p>
            <p className="text-xs text-faint">Rename, recolour, add your own</p>
          </div>
          <ChevronRight size={18} className="shrink-0 text-faint" />
        </Card>
      </Link>

      <Link to="/passive-income">
        <Card className="flex min-h-11 items-center gap-3">
          <PiggyBank size={18} className="shrink-0 text-accent-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Passive income</p>
            <p className="text-xs text-faint">Rent, dividends, freelance — tracked separately</p>
          </div>
          <ChevronRight size={18} className="shrink-0 text-faint" />
        </Card>
      </Link>

      <Link to="/debts">
        <Card className="flex min-h-11 items-center gap-3">
          <HandCoins size={18} className="shrink-0 text-accent-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Debts &amp; loans</p>
            <p className="text-xs text-faint">Money lent or borrowed, and your debt-to-credit ratio</p>
          </div>
          <ChevronRight size={18} className="shrink-0 text-faint" />
        </Card>
      </Link>

      <Link to="/people">
        <Card className="flex min-h-11 items-center gap-3">
          <Users size={18} className="shrink-0 text-accent-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">People</p>
            <p className="text-xs text-faint">Who you gave money to or took from — with reminders</p>
          </div>
          <ChevronRight size={18} className="shrink-0 text-faint" />
        </Card>
      </Link>

      <Link to="/report">
        <Card className="flex min-h-11 items-center gap-3">
          <FileText size={18} className="shrink-0 text-accent-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Monthly report</p>
            <p className="text-xs text-faint">Compare with last month and share it as a PDF</p>
          </div>
          <ChevronRight size={18} className="shrink-0 text-faint" />
        </Card>
      </Link>

      <Link to="/import">
        <Card className="flex min-h-11 items-center gap-3">
          <Upload size={18} className="shrink-0 text-accent-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Import bank statement</p>
            <p className="text-xs text-faint">CSV or PDF — auto-categorised from remarks</p>
          </div>
          <ChevronRight size={18} className="shrink-0 text-faint" />
        </Card>
      </Link>

      <UpiSection />

      <ThemeSection />

      <CurrencySection />

      <PaymentModesSection />

      <AppLockSection />

      <RemindersSection />

      <BackupSection />

      <AutoBackupSection />

      <p className="pb-2 text-center text-xs text-faint">
        MyWallet v{APP_VERSION_NAME} ({APP_VERSION_CODE})
      </p>
    </div>
  )
}
