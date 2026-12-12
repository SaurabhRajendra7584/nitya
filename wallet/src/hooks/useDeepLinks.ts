import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

/**
 * Handles the Android "Add expense" home-screen shortcut (long-press the app
 * icon). The shortcut opens `expensetracker://add-expense` — see
 * android/app/src/main/AndroidManifest.xml's second intent-filter and
 * res/xml/shortcuts.xml — which Capacitor surfaces as `appUrlOpen`. Routed
 * through the same background-location overlay pattern as the in-app FAB, so
 * it looks identical whichever way the sheet was opened.
 */
export function useDeepLinks(): void {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    const listener = CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      if (new URL(url).host !== 'add-expense') return
      navigate('/expenses/new', { state: { backgroundLocation: location } })
    })

    return () => {
      listener.then((handle) => handle.remove())
    }
    // Re-subscribing on every route change keeps the closure's `location`
    // current, so the shortcut always overlays on top of wherever the user
    // actually is rather than a stale background captured at mount.
  }, [navigate, location])

  useEffect(() => {
    // A cold start via the shortcut delivers the same URL as the app's very
    // first launch event, which addListener above would otherwise miss.
    if (!Capacitor.isNativePlatform()) return

    CapacitorApp.getLaunchUrl().then((result) => {
      if (result && new URL(result.url).host === 'add-expense') {
        navigate('/expenses/new', { state: { backgroundLocation: location } })
      }
    })
    // Intentionally once, on mount only — a cold-start launch URL is only
    // ever relevant the first time the app renders.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
