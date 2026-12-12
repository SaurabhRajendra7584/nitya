import clsx from 'clsx'
import type { Category } from '../../../types'
import { withAlpha } from '../../../lib/categoryPalette'
import { getCategoryIcon } from '../lib/icons'

export function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: Category[]
  value: number | null
  onChange: (id: number) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {categories.map((category) => {
        const Icon = getCategoryIcon(category.icon)
        const isSelected = value === category.id

        return (
          <button
            key={category.id}
            type="button"
            onClick={() => onChange(category.id)}
            className={clsx(
              'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all',
              isSelected ? 'border-transparent' : 'border-line opacity-50',
            )}
            style={
              isSelected
                ? {
                    backgroundColor: withAlpha(category.color),
                    color: category.color,
                    boxShadow: `0 0 0 1.5px ${category.color}`,
                  }
                : { color: 'var(--color-content)' }
            }
          >
            <Icon size={14} strokeWidth={2.25} />
            {category.name}
          </button>
        )
      })}
    </div>
  )
}
