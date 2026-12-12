import { Banknote, CreditCard, Landmark, Wallet } from 'lucide-react'
import type { ComponentType } from 'react'
import type { AccountType } from '../../../types'

export const ACCOUNT_TYPES: Array<{
  value: AccountType
  label: string
  icon: ComponentType<{ size?: number; className?: string; strokeWidth?: number }>
}> = [
  { value: 'cash', label: 'Cash', icon: Banknote },
  { value: 'bank', label: 'Bank', icon: Landmark },
  { value: 'card', label: 'Card', icon: CreditCard },
  { value: 'wallet', label: 'Wallet', icon: Wallet },
]

export function getAccountIcon(type: AccountType) {
  return (ACCOUNT_TYPES.find((entry) => entry.value === type) ?? ACCOUNT_TYPES[0]).icon
}

export function getAccountTypeLabel(type: AccountType): string {
  return (ACCOUNT_TYPES.find((entry) => entry.value === type) ?? ACCOUNT_TYPES[0]).label
}
