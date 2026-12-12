import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SENTIMENT_CHART_COLORS, SENTIMENT_LABEL_TEXT } from '@/lib/sentiment'
import type { SentimentLabel, TopicStat } from '@/types/api'

const STACK: SentimentLabel[] = ['positive', 'neutral', 'mixed', 'negative']
const AXIS_TICK = { fill: '#64748b', fontSize: 12 }

export interface TopicsBarChartProps {
  topics: TopicStat[]
}

/** Horizontal bars per topic, stacked by sentiment (positive → negative). */
export function TopicsBarChart({ topics }: TopicsBarChartProps) {
  const height = Math.max(160, topics.length * 36 + 48)
  const label =
    'Top topics by mentions: ' +
    topics.map((t) => `${t.topic} ${t.count} (${t.positive} positive, ${t.negative} negative)`).join('; ')

  return (
    <>
      <div style={{ height }} className="w-full" role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={topics} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap={8}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
            <YAxis
              type="category"
              dataKey="topic"
              width={110}
              tick={{ ...AXIS_TICK, fill: '#334155' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: string) => (v.length > 16 ? `${v.slice(0, 15)}…` : v)}
            />
            <Tooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
            {STACK.map((l, i) => (
              <Bar
                key={l}
                dataKey={l}
                name={SENTIMENT_LABEL_TEXT[l]}
                stackId="sentiment"
                fill={SENTIMENT_CHART_COLORS[l]}
                stroke="#ffffff"
                strokeWidth={1}
                radius={i === STACK.length - 1 ? [0, 4, 4, 0] : 0}
                maxBarSize={22}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Top topics</caption>
        <thead>
          <tr>
            <th scope="col">Topic</th>
            <th scope="col">Mentions</th>
            {STACK.map((l) => (
              <th key={l} scope="col">
                {SENTIMENT_LABEL_TEXT[l]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {topics.map((t) => (
            <tr key={t.topic}>
              <th scope="row">{t.topic}</th>
              <td>{t.count}</td>
              {STACK.map((l) => (
                <td key={l}>{t[l]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export default TopicsBarChart
