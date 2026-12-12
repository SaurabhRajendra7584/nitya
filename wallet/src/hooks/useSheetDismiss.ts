import { useEffect, useRef, type MouseEvent } from 'react'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Shared dismissal + focus behaviour for the app's bottom sheets: Escape and
 * backdrop tap close them, and Tab stays inside so focus can't wander onto the
 * page (and bottom nav) still rendered behind the open sheet.
 *
 * Spread `backdropProps` on the full-screen overlay and `dialogProps` on the
 * sheet panel itself.
 */
export function useSheetDismiss(onClose: () => void) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  // Read through a ref so the effect below can run once on mount. Keying it on
  // onClose instead would re-run on every parent render (callers pass inline
  // arrows), and each cleanup would restore focus outside the open sheet —
  // pulling the caret out of whatever field the user was typing in.
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const container = dialogRef.current

    // Sheets that autoFocus a field have already placed focus inside by now.
    if (container && !container.contains(document.activeElement)) {
      container.focus()
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }

      if (event.key !== 'Tab' || !container) return

      const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      if (focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement

      if (event.shiftKey && (active === first || !container.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
  }, [])

  function handleBackdropMouseDown(event: MouseEvent<HTMLDivElement>) {
    // Only a press that starts on the backdrop itself dismisses — a drag that
    // began inside the sheet and released out here must not.
    if (event.target === event.currentTarget) onCloseRef.current()
  }

  return {
    backdropProps: { onMouseDown: handleBackdropMouseDown },
    dialogProps: {
      ref: dialogRef,
      role: 'dialog' as const,
      'aria-modal': true,
      tabIndex: -1,
    },
  }
}
