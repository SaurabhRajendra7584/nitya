import clsx from 'clsx'
import type { Category } from '../../../types'
import { withAlpha } from '../../../lib/categoryPalette'
import { getCategoryIcon } from '../lib/icons'

export function CategoryChip({
  category,
  size = 'md',
}: {
  category: Category
  size?: 'sm' | 'md'
}) {
  const Icon = getCategoryIcon(category.icon)
  const isSm = size === 'sm'

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        className={clsx(
          'flex shrink-0 items-center justify-center rounded-full',
          isSm ? 'h-7 w-7' : 'h-9 w-9',
        )}
        style={{ backgroundColor: withAlpha(category.color), color: category.color }}
      >
        <Icon size={isSm ? 14 : 18} strokeWidth={2.25} />
      </span>
      <span className={clsx('truncate font-medium', isSm ? 'text-xs' : 'text-sm')}>
        {category.name}
      </span>
    </div>
  )
}
