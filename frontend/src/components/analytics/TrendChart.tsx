import { useMemo } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { SENTIMENT_CHART_COLORS, SENTIMENT_LABEL_TEXT } from '@/lib/sentiment'
import { formatShortDate } from '@/services/analyticsService'
import type { SentimentLabel, TrendPoint } from '@/types/api'

const STACK: SentimentLabel[] = ['positive', 'neutral', 'mixed', 'negative']
const PENDING_COLOR = '#cbd5e1'
const RATING_COLOR = '#4f46e5'
const AXIS_TICK = { fill: '#64748b', fontSize: 12 }

export interface TrendChartProps {
  points: TrendPoint[]
  /** Overlay the average rating as a line on a right-hand 1-5 axis. */
  showRating?: boolean
}

/** Responses per day stacked by sentiment, optionally with the average rating. */
export function TrendChart({ points, showRating = false }: TrendChartProps) {
  const data = useMemo(
    () =>
      points.map((p) => ({
        ...p,
        unanalyzed: Math.max(0, p.responses - p.positive - p.neutral - p.negative - p.mixed),
      })),
    [points],
  )
  const total = points.reduce((sum, p) => sum + p.responses, 0)
  const busiest = points.reduce<TrendPoint | null>((best, p) => (!best || p.responses > best.responses ? p : best), null)
  const first = points[0]?.date
  const last = points[points.length - 1]?.date
  const label =
    first && last
      ? `Daily responses from ${formatShortDate(first)} to ${formatShortDate(last)}: ${total} in total` +
        (busiest && busiest.responses > 0 ? `, busiest day ${formatShortDate(busiest.date)} with ${busiest.responses}.` : '.')
      : 'Daily responses'

  return (
    <>
      <div className="h-72 w-full" role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: showRating ? 4 : 12, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={formatShortDate}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={{ stroke: '#e2e8f0' }}
              minTickGap={24}
              interval="preserveStartEnd"
            />
            <YAxis yAxisId="count" allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} />
            {showRating && (
              <YAxis
                yAxisId="rating"
                orientation="right"
                domain={[1, 5]}
                ticks={[1, 2, 3, 4, 5]}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                width={32}
                label={{ value: '★', position: 'insideTopRight', fill: '#64748b', fontSize: 12 }}
              />
            )}
            <Tooltip
              labelFormatter={(value) => formatShortDate(String(value))}
              formatter={(value, name) => {
                if (name === 'Avg rating') return [value === null || value === undefined ? '—' : Number(value).toFixed(2), name]
                return [value, name]
              }}
              contentStyle={{ borderRadius: 12, fontSize: 12 }}
            />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
            {STACK.map((label) => (
              <Area
                key={label}
                yAxisId="count"
                type="monotone"
                dataKey={label}
                name={SENTIMENT_LABEL_TEXT[label]}
                stackId="sentiment"
                stroke={SENTIMENT_CHART_COLORS[label]}
                strokeWidth={1.5}
                fill={SENTIMENT_CHART_COLORS[label]}
                fillOpacity={0.35}
                isAnimationActive={false}
              />
            ))}
            <Area
              yAxisId="count"
              type="monotone"
              dataKey="unanalyzed"
              name="Not analysed"
              stackId="sentiment"
              stroke={PENDING_COLOR}
              strokeWidth={1.5}
              fill={PENDING_COLOR}
              fillOpacity={0.35}
              isAnimationActive={false}
            />
            {showRating && (
              <Line
                yAxisId="rating"
                type="monotone"
                dataKey="avg_rating"
                name="Avg rating"
                stroke={RATING_COLOR}
                strokeWidth={2}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Responses per day</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Responses</th>
            {STACK.map((l) => (
              <th key={l} scope="col">
                {SENTIMENT_LABEL_TEXT[l]}
              </th>
            ))}
            <th scope="col">Avg rating</th>
          </tr>
        </thead>
        <tbody>
          {points
            .filter((p) => p.responses > 0)
            .map((p) => (
              <tr key={p.date}>
                <th scope="row">{p.date}</th>
                <td>{p.responses}</td>
                {STACK.map((l) => (
                  <td key={l}>{p[l]}</td>
                ))}
                <td>{p.avg_rating ?? '—'}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </>
  )
}

export default TrendChart
