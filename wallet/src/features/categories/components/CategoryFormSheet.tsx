import { useState } from 'react'
import { X } from 'lucide-react'
import clsx from 'clsx'
import type { Category } from '../../../types'
import { createCategory, updateCategory } from '../../../db/repositories/categories'
import { CATEGORY_ICON_NAMES, CATEGORY_ICON_MAP } from '../lib/icons'
import { CATEGORY_COLOR_SWATCHES } from '../lib/colors'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'

export function CategoryFormSheet({
  category,
  onClose,
}: {
  category?: Category
  onClose: () => void
}) {
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? CATEGORY_ICON_NAMES[0])
  const [color, setColor] = useState(category?.color ?? CATEGORY_COLOR_SWATCHES[0])
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  const isEditing = category !== undefined

  async function handleSubmit() {
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Enter a category name.')
      return
    }

    setIsSaving(true)
    try {
      if (category) {
        await updateCategory(category.id, { name: trimmedName, icon, color })
      } else {
        await createCategory({ name: trimmedName, icon, color })
      }
      onClose()
    } catch {
      setError('Could not save this category. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label={isEditing ? 'Edit category' : 'Add category'}
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">
            {isEditing ? 'Edit category' : 'Add category'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 flex min-h-11 min-w-11 items-center justify-center rounded-full text-subtle active:bg-pressed"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Name</label>
            <input
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                if (error) setError(null)
              }}
              placeholder="e.g. Subscriptions"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
            {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Icon</label>
            <div className="grid grid-cols-6 gap-2">
              {CATEGORY_ICON_NAMES.map((iconName) => {
                const Icon = CATEGORY_ICON_MAP[iconName]
                const isSelected = icon === iconName
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setIcon(iconName)}
                    aria-label={iconName}
                    className={clsx(
                      'flex h-10 w-10 items-center justify-center rounded-xl border transition-colors',
                      isSelected
                        ? 'border-accent-to bg-pressed text-accent-ink'
                        : 'border-line text-subtle',
                    )}
                  >
                    <Icon size={18} strokeWidth={2.25} />
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">Color</label>
            <div className="flex flex-wrap gap-2.5">
              {CATEGORY_COLOR_SWATCHES.map((swatch) => {
                const isSelected = color === swatch
                return (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={swatch}
                    className="h-10 w-10 rounded-full transition-transform active:scale-95"
                    style={{
                      backgroundColor: swatch,
                      boxShadow: isSelected
                        ? `0 0 0 2px var(--color-surface-hi), 0 0 0 4px ${swatch}`
                        : undefined,
                    }}
                  />
                )
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {isEditing ? 'Save changes' : 'Add category'}
          </button>
        </div>
      </div>
    </div>
  )
}
