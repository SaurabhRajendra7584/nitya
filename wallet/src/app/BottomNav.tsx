import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Receipt, PiggyBank, Repeat, CircleUser, ListChecks } from 'lucide-react'
import clsx from 'clsx'
import { getDoItBridge, isEmbeddedInDoIt } from '../lib/embedded'

const TABS = [
  { to: '/', label: 'Home', icon: LayoutDashboard },
  { to: '/expenses', label: 'Expenses', icon: Receipt },
  { to: '/budgets', label: 'Budgets', icon: PiggyBank },
  { to: '/recurring', label: 'Recurring', icon: Repeat },
  { to: '/account', label: 'Account', icon: CircleUser },
]

const TAB_CLASS = 'flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors'

export function BottomNav() {
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line-soft bg-surface/95 backdrop-blur-lg">
      <ul className="mx-auto flex max-w-md items-center justify-between px-2">
        {/* Inside the Do-It app, the first tab switches back to the task list. */}
        {isEmbeddedInDoIt && (
          <li className="flex-1">
            <button
              type="button"
              onClick={() => getDoItBridge()?.openTasks()}
              className={clsx(TAB_CLASS, 'w-full text-faint')}
            >
              <ListChecks size={22} strokeWidth={2} />
              Tasks
            </button>
          </li>
        )}
        {TABS.map(({ to, label, icon: Icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) => clsx(TAB_CLASS, isActive ? 'text-content' : 'text-faint')}
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={22}
                    strokeWidth={isActive ? 2.25 : 2}
                    className={isActive ? 'text-accent-ink' : ''}
                  />
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
