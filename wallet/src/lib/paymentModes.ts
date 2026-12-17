import type { CustomPaymentMode, PaymentMode } from '../types'

export interface PaymentModeOption {
  value: PaymentMode
  label: string
}

export const BUILT_IN_PAYMENT_MODES: PaymentModeOption[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'upi', label: 'UPI' },
  { value: 'psh', label: 'PSH' },
]

const MODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,29}$/

// Module-level, like the display currency: App sets it from the stored
// preference before its children render, so the many label lookups stay plain
// synchronous calls.
let customModes: PaymentModeOption[] = []
let customSignature = ''

export function setCustomPaymentModes(modes: CustomPaymentMode[] | undefined): void {
  const next = modes ?? []
  const signature = next.map((mode) => `${mode.value}:${mode.label}`).join('|')
  if (signature === customSignature) return
  customSignature = signature
  customModes = next.map(({ value, label }) => ({ value, label }))
}

/** Built-ins first, in their fixed order, then the user's own in the order they were added. */
export function getPaymentModes(): PaymentModeOption[] {
  return [...BUILT_IN_PAYMENT_MODES, ...customModes]
}

export function isBuiltInPaymentMode(value: string): boolean {
  return BUILT_IN_PAYMENT_MODES.some((mode) => mode.value === value)
}

/** Any well-formed slug — whether it's still in the list is a separate question, since a mode can outlive the label. */
export function isPaymentMode(value: unknown): value is PaymentMode {
  return typeof value === 'string' && MODE_PATTERN.test(value)
}

export function slugifyPaymentMode(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
}

function prettify(slug: string): string {
  const spaced = slug.replace(/[-_]+/g, ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

export function paymentModeLabel(mode: PaymentMode | null | undefined): string {
  if (!mode) return ''
  return getPaymentModes().find((option) => option.value === mode)?.label ?? prettify(mode)
}
