/**
 * An indeterminate progress bar — for work whose duration isn't known up
 * front (parsing a file, writing a batch of rows), so it never fakes a
 * percentage it can't back up.
 */
export function ProgressBar({ label }: { label?: string }) {
  return (
    <div className="space-y-3 py-2">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
        <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-accent-from to-accent-to animate-progress-indeterminate" />
      </div>
      {label && <p className="text-center text-sm text-subtle">{label}</p>}
    </div>
  )
}
