import type { ToastAction, ToastTone } from '../components/ui/Toast'

/**
 * An app-wide toast that outlives the screen that raised it. Deleting from a
 * sheet closes the sheet straight away, so its own local toast would unmount
 * before anyone could press "Undo" — this one is hosted once in App instead.
 */
export interface Notice {
  id: number
  message: string
  tone?: ToastTone
  action?: ToastAction
}

type Listener = (notice: Notice) => void

const listeners = new Set<Listener>()
let nextId = 1

export function showNotice(notice: Omit<Notice, 'id'>): void {
  const withId = { ...notice, id: nextId++ }
  for (const listener of listeners) listener(withId)
}

export function subscribeNotices(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
