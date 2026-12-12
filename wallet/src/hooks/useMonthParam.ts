import { useSearchParams } from 'react-router-dom'
import { monthKeyOf, todayKey } from '../lib/dates'

const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

export function useMonthParam(): [string, (next: string) => void] {
  const [searchParams, setSearchParams] = useSearchParams()

  const rawMonth = searchParams.get('month')
  const monthKey =
    rawMonth && MONTH_KEY_PATTERN.test(rawMonth) ? rawMonth : monthKeyOf(todayKey())

  const setMonthKey = (next: string) => {
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('month', next)
    setSearchParams(nextParams, { replace: true })
  }

  return [monthKey, setMonthKey]
}
