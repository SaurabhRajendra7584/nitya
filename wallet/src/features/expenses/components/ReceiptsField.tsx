import { useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { MAX_RECEIPTS_PER_EXPENSE } from '../../../db/repositories/receipts'
import { pickReceiptImage } from '../../../lib/receiptImage'

export interface ReceiptDraft {
  /** Present for a photo already saved; absent for one added in this session. */
  id?: number
  dataUrl: string
}

export function ReceiptsField({
  receipts,
  onAdd,
  onRemove,
}: {
  receipts: ReceiptDraft[]
  onAdd: (dataUrl: string) => void
  onRemove: (index: number) => void
}) {
  const [viewing, setViewing] = useState<number | null>(null)
  const [isPicking, setIsPicking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleAdd() {
    setIsPicking(true)
    setError(null)
    try {
      const dataUrl = await pickReceiptImage()
      if (dataUrl) onAdd(dataUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that photo.")
    } finally {
      setIsPicking(false)
    }
  }

  const viewed = viewing !== null ? receipts[viewing] : undefined

  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-subtle">
        Receipts <span className="text-faint">(optional)</span>
      </label>

      <div className="flex flex-wrap gap-2">
        {receipts.map((receipt, index) => (
          <div key={receipt.id ?? `new-${index}`} className="relative h-16 w-16">
            <button
              type="button"
              onClick={() => setViewing(index)}
              aria-label="View receipt"
              className="h-16 w-16 overflow-hidden rounded-xl border border-line"
            >
              <img src={receipt.dataUrl} alt="" className="h-full w-full object-cover" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(index)}
              aria-label="Remove receipt"
              className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface-hi text-subtle shadow active:bg-pressed"
            >
              <X size={14} />
            </button>
          </div>
        ))}

        {receipts.length < MAX_RECEIPTS_PER_EXPENSE && (
          <button
            type="button"
            onClick={handleAdd}
            disabled={isPicking}
            aria-label="Add receipt photo"
            className="flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-line text-[10px] font-medium text-subtle active:bg-pressed disabled:opacity-50"
          >
            <ImagePlus size={18} />
            {isPicking ? 'Adding…' : 'Add'}
          </button>
        )}
      </div>

      {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}

      {viewed && (
        <div
          role="dialog"
          aria-label="Receipt"
          onClick={() => setViewing(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4"
        >
          <img src={viewed.dataUrl} alt="Receipt" className="max-h-full max-w-full rounded-lg object-contain" />
          <button
            type="button"
            onClick={() => setViewing(null)}
            aria-label="Close"
            className="absolute right-3 top-3 flex min-h-11 min-w-11 items-center justify-center rounded-full bg-black/60 text-white"
            style={{ marginTop: 'env(safe-area-inset-top)' }}
          >
            <X size={20} />
          </button>
        </div>
      )}
    </div>
  )
}
