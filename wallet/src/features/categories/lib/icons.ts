import type { ComponentType } from 'react'
import {
  UtensilsCrossed,
  Car,
  ShoppingBag,
  Receipt,
  HeartPulse,
  Film,
  ShoppingCart,
  Plane,
  GraduationCap,
  Home,
  Gift,
  MoreHorizontal,
  Zap,
  Wifi,
  Dumbbell,
  Coffee,
  Fuel,
  Smartphone,
  PiggyBank,
  Briefcase,
} from 'lucide-react'

export const CATEGORY_ICON_NAMES: string[] = [
  'UtensilsCrossed',
  'Car',
  'ShoppingBag',
  'Receipt',
  'HeartPulse',
  'Film',
  'ShoppingCart',
  'Plane',
  'GraduationCap',
  'Home',
  'Gift',
  'MoreHorizontal',
  'Zap',
  'Wifi',
  'Dumbbell',
  'Coffee',
  'Fuel',
  'Smartphone',
  'PiggyBank',
  'Briefcase',
]

export const CATEGORY_ICON_MAP: Record<
  string,
  ComponentType<{ size?: number; className?: string; strokeWidth?: number }>
> = {
  UtensilsCrossed,
  Car,
  ShoppingBag,
  Receipt,
  HeartPulse,
  Film,
  ShoppingCart,
  Plane,
  GraduationCap,
  Home,
  Gift,
  MoreHorizontal,
  Zap,
  Wifi,
  Dumbbell,
  Coffee,
  Fuel,
  Smartphone,
  PiggyBank,
  Briefcase,
}

export function getCategoryIcon(
  name: string,
): ComponentType<{ size?: number; className?: string; strokeWidth?: number }> {
  return CATEGORY_ICON_MAP[name] ?? CATEGORY_ICON_MAP.MoreHorizontal
}
