import { CheckCircle2 } from 'lucide-react'

export function ImportSuccessModal({
  period,
  detail,
  onContinue,
}: {
  /** A phrase from describeImportPeriod, e.g. "for August 2026" or "from Aug 28 to Sep 5, 2026". */
  period: string
  detail: string
  onContinue: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-backdrop p-6">
      <div className="w-full max-w-xs rounded-3xl border border-line-soft bg-surface-hi p-6 text-center shadow-lg shadow-black/40">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-safe/15 animate-pop-in">
          <CheckCircle2 size={36} className="text-safe" strokeWidth={2} />
        </div>

        {/* Not `text-base`: this theme defines a semantic color named "base"
            (the page background), and Tailwind's generated `text-base` color
            utility silently wins over the built-in font-size one of the same
            name — same near-invisible-text trap as ErrorBoundary.tsx. */}
        <p className="text-[15px] font-medium text-content">Transactions {period} loaded</p>
        <p className="mt-1.5 text-xs text-faint">{detail}</p>

        <button
          type="button"
          onClick={onContinue}
          className="mt-5 w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
        >
          Continue
        </button>
      </div>
    </div>
  )
}
