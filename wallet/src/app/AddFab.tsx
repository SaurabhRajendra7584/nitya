import { Link, useLocation } from 'react-router-dom'
import { Plus } from 'lucide-react'

export function AddFab() {
  const location = useLocation()

  return (
    <Link
      to="/expenses/new"
      state={{ backgroundLocation: location }}
      aria-label="Add expense"
      className="fixed right-4 bottom-20 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-accent-from to-accent-to text-on-accent shadow-xl shadow-accent-from/40 ring-4 ring-base/60 transition-transform active:scale-90"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <Plus size={26} strokeWidth={2.5} />
    </Link>
  )
}
