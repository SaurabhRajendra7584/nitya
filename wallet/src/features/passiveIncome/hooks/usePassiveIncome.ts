import { useLiveQuery } from 'dexie-react-hooks'
import {
  listPassiveIncomeForMonth,
  sumPassiveIncomeForMonth,
} from '../../../db/repositories/passiveIncome'
import type { PassiveIncomeEntry } from '../../../types'

export function usePassiveIncomeForMonth(monthKey: string): PassiveIncomeEntry[] | undefined {
  return useLiveQuery(() => listPassiveIncomeForMonth(monthKey), [monthKey])
}

export function usePassiveIncomeTotal(monthKey: string): number | undefined {
  return useLiveQuery(() => sumPassiveIncomeForMonth(monthKey), [monthKey])
}
