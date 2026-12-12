import type { PropsWithChildren } from 'react'
import clsx from 'clsx'

export function Card({ children, className }: PropsWithChildren<{ className?: string }>) {
  return (
    <div
      className={clsx(
        'rounded-2xl border border-line-soft bg-surface p-4 shadow-lg shadow-black/20',
        className,
      )}
    >
      {children}
    </div>
  )
}
