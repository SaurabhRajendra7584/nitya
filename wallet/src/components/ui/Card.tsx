import type { PropsWithChildren } from 'react'
import clsx from 'clsx'

export function Card({ children, className }: PropsWithChildren<{ className?: string }>) {
  return (
    <div
      className={clsx(
        'rounded-3xl border border-line-soft bg-surface p-4 shadow-[var(--shadow-card)]',
        className,
      )}
    >
      {children}
    </div>
  )
}
