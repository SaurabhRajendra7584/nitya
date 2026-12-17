import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2, Plus, X } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { useCategories } from '../hooks/useCategories'
import { CategoryChip } from '../components/CategoryChip'
import { CategoryFormSheet } from '../components/CategoryFormSheet'
import { deleteCategory, restoreCategory } from '../../../db/repositories/categories'
import { showNotice } from '../../../lib/notice'
import type { Category } from '../../../types'

export function CategoriesPage() {
  const categories = useCategories()
  const [activeSheet, setActiveSheet] = useState<'create' | Category | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete(category: Category) {
    try {
      const removed = await deleteCategory(category.id)
      if (removed) {
        showNotice({
          message: `Deleted ${removed.category.name}`,
          action: {
            label: 'Undo',
            run: () => {
              restoreCategory(removed).catch(() =>
                showNotice({ message: 'Could not restore that category.', tone: 'warning' }),
              )
            },
          },
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete category.')
    }
  }

  return (
    <div className="space-y-4 px-4 pt-6">
      <div className="flex items-center gap-3">
        <Link
          to="/settings"
          aria-label="Back to Settings"
          className="-ml-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
        >
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-lg font-medium tracking-tight">Categories</h1>
      </div>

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

      <div className="space-y-2">
        {categories === undefined && <Card className="text-sm text-faint">Loading…</Card>}
        {categories?.length === 0 && (
          <Card className="text-sm text-faint">No categories yet.</Card>
        )}
        {categories?.map((category) => (
          <Card key={category.id} className="flex items-center justify-between gap-2">
            <CategoryChip category={category} />
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => setActiveSheet(category)}
                aria-label={`Edit ${category.name}`}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
              >
                <Pencil size={16} />
              </button>
              <button
                onClick={() => handleDelete(category)}
                aria-label={`Delete ${category.name}`}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-danger/20 active:text-danger"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </Card>
        ))}
      </div>

      <button
        onClick={() => setActiveSheet('create')}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
      >
        <Plus size={18} strokeWidth={2.5} />
        Add category
      </button>

      {activeSheet !== null && (
        <CategoryFormSheet
          category={activeSheet === 'create' ? undefined : activeSheet}
          onClose={() => setActiveSheet(null)}
        />
      )}
    </div>
  )
}
