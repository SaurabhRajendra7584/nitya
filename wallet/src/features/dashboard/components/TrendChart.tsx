import { format, parseISO } from 'date-fns'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import type { MonthlyTotal } from '../hooks/useMonthlyTrend'
import { formatMinor } from '../../../lib/currency'
import { Card } from '../../../components/ui/Card'

function monthTick(monthKey: string): string {
  return format(parseISO(`${monthKey}-01`), 'MMM')
}

export function TrendChart({ data }: { data: MonthlyTotal[] }) {
  const hasSpending = data.some((entry) => entry.totalMinor > 0)

  if (!hasSpending) {
    return (
      <Card>
        <p className="mb-2 text-sm font-medium text-muted">Last 6 months</p>
        <p className="flex h-40 items-center justify-center text-center text-sm text-faint">
          No spending in the last 6 months.
        </p>
      </Card>
    )
  }

  return (
    <Card>
      <p className="mb-2 text-sm font-medium text-muted">Last 6 months</p>
      <ResponsiveContainer width="100%" height={160}>
        <BarChart data={data}>
          <XAxis
            dataKey="monthKey"
            tickFormatter={monthTick}
            axisLine={{ stroke: 'rgba(255,255,255,0.3)' }}
            tickLine={false}
            tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 12 }}
          />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.06)' }}
            contentStyle={{
              backgroundColor: 'var(--color-surface-hi)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 8,
            }}
            itemStyle={{ color: 'var(--color-content)' }}
            labelStyle={{ color: 'rgba(255,255,255,0.6)' }}
            labelFormatter={(label) => monthTick(String(label))}
            formatter={(value) => formatMinor(Number(value))}
          />
          <Bar dataKey="totalMinor" fill="var(--color-accent-to)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </Card>
  )
}
