import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import type { CategoryTotal } from '../lib/aggregate'
import { formatMinor } from '../../../lib/currency'
import { Card } from '../../../components/ui/Card'
import { CategoryChip } from '../../categories/components/CategoryChip'

export function CategoryDonutChart({ totals }: { totals: CategoryTotal[] }) {
  if (totals.length === 0) {
    return (
      <Card className="flex h-40 items-center justify-center text-center text-sm text-faint">
        No spending yet this month.
      </Card>
    )
  }

  const grandTotalMinor = totals.reduce((sum, entry) => sum + entry.totalMinor, 0)

  return (
    <Card>
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie
            data={totals}
            dataKey="totalMinor"
            nameKey={(entry: CategoryTotal) => entry.category.name}
            innerRadius="60%"
            outerRadius="90%"
            paddingAngle={2}
          >
            {totals.map((entry) => (
              <Cell key={entry.category.id} fill={entry.category.color} stroke="none" />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--color-surface-hi)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 8,
            }}
            itemStyle={{ color: 'var(--color-content)' }}
            formatter={(value) => formatMinor(Number(value))}
          />
        </PieChart>
      </ResponsiveContainer>

      <div className="mt-3 space-y-2.5">
        {totals.map((entry) => (
          <div key={entry.category.id} className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <CategoryChip category={entry.category} size="sm" />
            </div>
            <span className="shrink-0 text-right">
              <span className="tabular block text-sm font-medium">
                {formatMinor(entry.totalMinor)}
              </span>
              <span className="tabular block text-xs text-faint">
                {grandTotalMinor > 0 ? Math.round((entry.totalMinor / grandTotalMinor) * 100) : 0}%
              </span>
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}
