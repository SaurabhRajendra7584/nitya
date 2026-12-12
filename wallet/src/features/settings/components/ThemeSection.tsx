import { Monitor, Moon, Sun } from 'lucide-react'
import clsx from 'clsx'
import { Card } from '../../../components/ui/Card'
import { useTheme, type ThemePreference } from '../../../hooks/useTheme'

const OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
]

export function ThemeSection() {
  const { preference, resolved, setPreference } = useTheme()

  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-sm font-medium">Appearance</h2>
        <p className="mt-1 text-xs text-subtle">
          {preference === 'system'
            ? `Following your phone's setting — currently ${resolved}.`
            : `Always ${preference}.`}
        </p>
      </div>

      <div role="radiogroup" aria-label="Theme" className="flex gap-2">
        {OPTIONS.map(({ value, label, icon: Icon }) => {
          const isSelected = preference === value

          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setPreference(value)}
              className={clsx(
                'flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-medium transition-colors',
                isSelected
                  ? 'border-accent-to/60 bg-accent-to/10 text-accent-ink'
                  : 'border-line text-subtle active:bg-pressed',
              )}
            >
              <Icon size={16} />
              {label}
            </button>
          )
        })}
      </div>
    </Card>
  )
}
