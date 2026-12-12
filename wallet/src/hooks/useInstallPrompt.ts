import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState =
  /** Already running from the home screen / app window. */
  | 'installed'
  /** The browser handed us a real install prompt we can trigger. */
  | 'promptable'
  /** iOS never fires the install event — installing is a manual Share-sheet flow. */
  | 'ios-manual'
  /** Installable, but only through the browser's own menu. */
  | 'browser-menu'

// Chrome can fire beforeinstallprompt before React has mounted, so the event
// is captured at module load and replayed to whichever component asks for it.
let capturedPrompt: BeforeInstallPromptEvent | null = null
const subscribers = new Set<(event: BeforeInstallPromptEvent | null) => void>()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Suppress the browser's own mini-infobar in favour of the in-app card.
    event.preventDefault()
    capturedPrompt = event as BeforeInstallPromptEvent
    for (const notify of subscribers) notify(capturedPrompt)
  })

  window.addEventListener('appinstalled', () => {
    capturedPrompt = null
    for (const notify of subscribers) notify(null)
  })
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false

  const navigatorWithStandalone = window.navigator as Navigator & { standalone?: boolean }

  return (
    // Already the installed Android app. NOT `'Capacitor' in window` — merely
    // importing @capacitor/core defines that global in the plain web build
    // too, since both builds share one bundle; only isNativePlatform() reads
    // the actual bridge the native WebView injects at runtime.
    Capacitor.isNativePlatform() ||
    import.meta.env.VITE_NATIVE === '1' ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    // iOS Safari's non-standard flag, true when launched from the home screen.
    navigatorWithStandalone.standalone === true
  )
}

function isIos(): boolean {
  if (typeof window === 'undefined') return false

  const { userAgent, maxTouchPoints } = window.navigator

  return (
    /iPad|iPhone|iPod/.test(userAgent) ||
    // iPadOS 13+ reports a Mac user agent; touch points disambiguate it.
    (userAgent.includes('Macintosh') && maxTouchPoints > 1)
  )
}

export function useInstallPrompt(): {
  state: InstallState
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
} {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(capturedPrompt)
  const [isInstalled, setIsInstalled] = useState(isRunningStandalone)

  useEffect(() => {
    function handleCapturedChange(event: BeforeInstallPromptEvent | null) {
      setPromptEvent(event)
      if (event === null) setIsInstalled(isRunningStandalone())
    }

    subscribers.add(handleCapturedChange)

    const displayMode = window.matchMedia('(display-mode: standalone)')
    const handleDisplayModeChange = () => setIsInstalled(isRunningStandalone())
    displayMode.addEventListener('change', handleDisplayModeChange)

    return () => {
      subscribers.delete(handleCapturedChange)
      displayMode.removeEventListener('change', handleDisplayModeChange)
    }
  }, [])

  async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!promptEvent) return 'unavailable'

    try {
      await promptEvent.prompt()
      const { outcome } = await promptEvent.userChoice
      if (outcome === 'accepted') setIsInstalled(true)
      return outcome
    } catch {
      // A prompt event that's already been consumed rejects; nothing to do but
      // fall back to the manual instructions.
      return 'unavailable'
    } finally {
      // Either way the event can't be reused.
      capturedPrompt = null
      setPromptEvent(null)
    }
  }

  const state: InstallState = isInstalled
    ? 'installed'
    : promptEvent
      ? 'promptable'
      : isIos()
        ? 'ios-manual'
        : 'browser-menu'

  return { state, promptInstall }
}
