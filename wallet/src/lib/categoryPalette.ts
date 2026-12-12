// Category colors are runtime values applied via inline style, so tinted
// backgrounds can't use Tailwind's `/opacity` syntax — they need a literal
// 8-digit hex. `alpha` is the 2-digit hex suffix (e.g. '22' ≈ 13% opacity).
export function withAlpha(hexColor: string, alpha = '22'): string {
  return hexColor + alpha
}

export const CATEGORY_COLOR_SWATCHES: string[] = [
  '#6366f1',
  '#22d3ee',
  '#f59e0b',
  '#f43f5e',
  '#10b981',
  '#a855f7',
  '#ec4899',
  '#eab308',
  '#3b82f6',
  '#14b8a6',
  '#f97316',
  '#84cc16',
]
