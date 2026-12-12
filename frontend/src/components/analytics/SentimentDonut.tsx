import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { SENTIMENT_CHART_COLORS, SENTIMENT_LABEL_TEXT } from '@/lib/sentiment'
import type { SentimentCounts, SentimentLabel } from '@/types/api'
import { formatNumber } from './format'

const ORDER: SentimentLabel[] = ['positive', 'neutral', 'mixed', 'negative']

export interface SentimentDonutProps {
  counts: SentimentCounts
}

/** Donut of analysed responses by sentiment, with a legend that carries the counts. */
export function SentimentDonut({ counts }: SentimentDonutProps) {
  const data = ORDER.map((label) => ({
    label,
    name: SENTIMENT_LABEL_TEXT[label],
    value: counts[label],
  }))
  const analysed = data.reduce((sum, d) => sum + d.value, 0)
  const pct = (value: number) => (analysed ? Math.round((value / analysed) * 100) : 0)
  const summary = data.map((d) => `${d.name} ${d.value}`).join(', ')

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
      <div
        className="relative h-44 w-44 shrink-0"
        role="img"
        aria-label={`Sentiment of ${analysed} analysed responses: ${summary}`}
      >
        {analysed > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius="64%"
                outerRadius="100%"
                paddingAngle={analysed > 0 ? 2 : 0}
                stroke="#ffffff"
                strokeWidth={2}
                isAnimationActive={false}
              >
                {data.map((d) => (
                  <Cell key={d.label} fill={SENTIMENT_CHART_COLORS[d.label]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [`${formatNumber(Number(value))} (${pct(Number(value))}%)`, 'Responses']}
                contentStyle={{ borderRadius: 12, fontSize: 12 }}
              />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="size-full rounded-full border-[14px] border-muted" />
        )}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold text-foreground tabular-nums">{formatNumber(analysed)}</span>
          <span className="text-xs text-muted-foreground">analysed</span>
        </div>
      </div>

      <ul className="w-full space-y-2 text-sm" aria-label="Sentiment breakdown">
        {data.map((d) => (
          <li key={d.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-foreground">
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: SENTIMENT_CHART_COLORS[d.label] }}
                aria-hidden="true"
              />
              {d.name}
            </span>
            <span className="text-muted-foreground tabular-nums">
              <span className="font-medium text-foreground">{formatNumber(d.value)}</span> · {pct(d.value)}%
            </span>
          </li>
        ))}
        {counts.unanalyzed > 0 && (
          <li className="flex items-center justify-between gap-3 border-t border-border pt-2 text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full border border-slate-300" aria-hidden="true" />
              Not analysed yet
            </span>
            <span className="tabular-nums">{formatNumber(counts.unanalyzed)}</span>
          </li>
        )}
      </ul>
    </div>
  )
}

export default SentimentDonut
