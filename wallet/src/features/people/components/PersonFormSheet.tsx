import { useState } from 'react'
import { X } from 'lucide-react'
import { deletePerson, restorePerson, updatePerson } from '../../../db/repositories/people'
import { isValidUpiId } from '../../../lib/upi'
import { showNotice } from '../../../lib/notice'
import { useSheetDismiss } from '../../../hooks/useSheetDismiss'
import type { Person } from '../../../types'

/** Rename a person, add a note about them, or remove them along with their whole ledger. */
export function PersonFormSheet({
  person,
  entryCount,
  onClose,
  onDeleted,
}: {
  person: Person
  entryCount: number
  onClose: () => void
  onDeleted: () => void
}) {
  const [name, setName] = useState(person.name)
  const [note, setNote] = useState(person.note)
  const [upiId, setUpiId] = useState(person.upiId ?? '')
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const { backdropProps, dialogProps } = useSheetDismiss(onClose)

  async function handleSubmit() {
    if (!name.trim()) {
      setError('Enter a name.')
      return
    }
    if (upiId.trim() && !isValidUpiId(upiId)) {
      setError('That UPI ID looks wrong (name@bank).')
      return
    }

    setIsSaving(true)
    try {
      await updatePerson(person.id, { name, note, upiId: upiId.trim() })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this person. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    // Removing someone takes their whole history with them, so it needs a second tap.
    if (!isConfirmingDelete) {
      setIsConfirmingDelete(true)
      return
    }

    setIsSaving(true)
    try {
      const removed = await deletePerson(person.id)
      onClose()
      onDeleted()
      if (removed) {
        showNotice({
          message: `Deleted ${removed.person.name}`,
          action: {
            label: 'Undo',
            run: () => {
              restorePerson(removed).catch(() =>
                showNotice({ message: 'Could not restore that person.', tone: 'warning' }),
              )
            },
          },
        })
      }
    } catch {
      setError('Could not delete this person. Try again.')
      setIsConfirmingDelete(false)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div {...backdropProps} className="fixed inset-0 z-50 flex flex-col justify-end bg-backdrop">
      <div
        {...dialogProps}
        aria-label="Edit person"
        className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface-hi p-4 pb-10 focus:outline-none"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium tracking-tight">Edit person</h2>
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
              autoFocus
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                if (error) setError(null)
              }}
              placeholder="Name"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              Note <span className="text-faint">(optional)</span>
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. College friend, flatmate, landlord"
              className="w-full resize-none rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-subtle">
              UPI ID <span className="text-faint">(optional — for one-tap Pay)</span>
            </label>
            <input
              type="text"
              value={upiId}
              autoCapitalize="none"
              autoCorrect="off"
              onChange={(event) => setUpiId(event.target.value)}
              placeholder="name@bank"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-content placeholder:text-faint focus:border-accent-to/50 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-danger">{error}</p>}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            Save
          </button>

          <button
            type="button"
            onClick={handleDelete}
            disabled={isSaving}
            className={
              isConfirmingDelete
                ? 'w-full rounded-xl bg-danger py-3 text-sm font-medium text-white transition-transform active:scale-[0.98] disabled:opacity-60'
                : 'w-full rounded-xl border border-danger/30 bg-danger/10 py-3 text-sm font-medium text-danger transition-transform active:scale-[0.98] disabled:opacity-60'
            }
          >
            {isConfirmingDelete
              ? `Tap again to delete ${person.name}${entryCount > 0 ? ` and ${entryCount} ${entryCount === 1 ? 'entry' : 'entries'}` : ''}`
              : 'Delete person'}
          </button>
        </div>
      </div>
    </div>
  )
}
