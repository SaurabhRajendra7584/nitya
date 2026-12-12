import type { PaymentMode } from '../types'

/** Display order everywhere a mode is picked, filtered or charted. */
export const PAYMENT_MODES: { value: PaymentMode; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'upi', label: 'UPI' },
  { value: 'psh', label: 'PSH' },
]

const LABELS = new Map(PAYMENT_MODES.map((mode) => [mode.value, mode.label]))

export function isPaymentMode(value: unknown): value is PaymentMode {
  return typeof value === 'string' && LABELS.has(value as PaymentMode)
}

export function paymentModeLabel(mode: PaymentMode | null | undefined): string {
  return mode ? (LABELS.get(mode) ?? '') : ''
}
