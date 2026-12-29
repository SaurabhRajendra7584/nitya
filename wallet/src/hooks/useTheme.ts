import { useCallback, useEffect, useState } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'expense-tracker:theme'
const THEME_COLORS: Record<ResolvedTheme, string> = {
  dark: '#000000',
  light: '#f6f4ef',
}

function readPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  } catch {
    // Private-mode browsers can throw on access; fall through to the default.
  }
  return 'system'
}

function systemTheme(): ResolvedTheme {
  // Nitya's look is Pastel Paper; "system" now means light unless a dark theme is picked explicitly.
  return 'light'
}

function resolve(preference: ThemePreference): ResolvedTheme {
  return preference === 'system' ? systemTheme() : preference
}

/**
 * The CSS only knows two states, so "system" is resolved here and written to
 * <html data-theme>. Applied outside React (in applyTheme, called from
 * main.tsx before render) so the first paint is already the right colour
 * instead of flashing dark.
 */
export function applyTheme(theme: ResolvedTheme) {
  document.documentElement.dataset.theme = theme

  // Keeps the browser/Android chrome in step with the page.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLORS[theme])
}

export function applyStoredTheme() {
  applyTheme(resolve(readPreference()))
}

export function useTheme(): {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (next: ThemePreference) => void
} {
  const [preference, setPreferenceState] = useState<ThemePreference>(readPreference)
  const [resolved, setResolved] = useState<ResolvedTheme>(() => resolve(readPreference()))

  useEffect(() => {
    const next = resolve(preference)
    setResolved(next)
    applyTheme(next)

    if (preference !== 'system') return

    // Only "system" needs to keep listening — an explicit choice is fixed.
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const handleChange = () => {
      const fromSystem = systemTheme()
      setResolved(fromSystem)
      applyTheme(fromSystem)
    }

    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [preference])

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // The theme still applies for this session even if it can't be saved.
    }
  }, [])

  return { preference, resolved, setPreference }
}
