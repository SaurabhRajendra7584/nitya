const MY_UPI_KEY = 'expense-tracker:my-upi-id'

/** name@bank — loose on purpose, since handles vary (phone@ybl, name.x@okhdfcbank…). */
export function isValidUpiId(value: string): boolean {
  return /^[A-Za-z0-9._-]{2,}@[A-Za-z][A-Za-z0-9]{1,}$/.test(value.trim())
}

export function getMyUpiId(): string {
  try {
    return window.localStorage.getItem(MY_UPI_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setMyUpiId(value: string): void {
  try {
    if (value.trim()) window.localStorage.setItem(MY_UPI_KEY, value.trim())
    else window.localStorage.removeItem(MY_UPI_KEY)
  } catch {
    // Non-fatal.
  }
}

/** A upi://pay deep link — opens the user's UPI app with payee, amount and note pre-filled. */
export function buildUpiLink(input: { vpa: string; name: string; amountMinor: number; note: string }): string {
  const params = new URLSearchParams({
    pa: input.vpa.trim(),
    pn: input.name,
    am: (input.amountMinor / 100).toFixed(2),
    cu: 'INR',
    tn: input.note,
  })
  return `upi://pay?${params.toString().replace(/\+/g, '%20')}`
}
