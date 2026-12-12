import { ArrowDownRight, ArrowUpRight, Gauge, MessagesSquare, Minus, Star, ThumbsUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AnalyticsOverview } from '@/types/api'
import { StatCard } from './StatCard'
import { formatChangePct, formatNumber, formatPct, formatRating, npsBand } from './format'

export interface OverviewStatsProps {
  overview: AnalyticsOverview | undefined
  loading?: boolean
}

function ChangeIndicator({ change }: { change: number | null }) {
  if (change === null) return <span>No data for the previous period</span>
  const Icon = change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : Minus
  const tone = change > 0 ? 'text-green-700' : change < 0 ? 'text-red-700' : 'text-muted-foreground'
  const direction = change > 0 ? 'up' : change < 0 ? 'down' : 'unchanged'
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn('inline-flex items-center gap-0.5 font-medium', tone)}>
        <Icon className="size-3.5" aria-hidden="true" />
        <span className="sr-only">{direction}</span>
        {formatChangePct(change)}
      </span>
      vs previous period
    </span>
  )
}

/** The four headline numbers: responses, average rating, NPS and % positive. */
export function OverviewStats({ overview, loading = false }: OverviewStatsProps) {
  const band = npsBand(overview?.nps ?? null)
  const counts = overview?.sentiment_counts

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Responses"
        icon={MessagesSquare}
        loading={loading || !overview}
        value={overview ? formatNumber(overview.total_responses) : null}
        footer={overview && <ChangeIndicator change={overview.responses_change_pct} />}
      />
      <StatCard
        label="Avg rating"
        icon={Star}
        loading={loading || !overview}
        value={
          overview && (
            <span className="inline-flex items-baseline gap-1">
              {formatRating(overview.avg_rating)}
              {overview.avg_rating !== null && (
                <>
                  <Star className="size-5 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <span className="sr-only">out of 5 stars</span>
                </>
              )}
            </span>
          )
        }
        footer="Rating questions, 1 to 5"
      />
      <StatCard
        label="NPS"
        icon={Gauge}
        loading={loading || !overview}
        value={overview ? (overview.nps === null ? '—' : overview.nps) : null}
        footer={
          band ? (
            <span
              className={cn('inline-flex items-center rounded-full px-2 py-0.5 font-medium ring-1 ring-inset', band.className)}
            >
              {band.label}
            </span>
          ) : (
            'No NPS answers yet'
          )
        }
      />
      <StatCard
        label="% Positive"
        icon={ThumbsUp}
        loading={loading || !overview}
        value={overview ? formatPct(overview.positive_pct) : null}
        footer={
          counts &&
          (overview?.positive_pct !== null
            ? `${formatNumber(counts.positive)} positive responses`
            : counts.unanalyzed > 0
              ? 'Analysis in progress'
              : 'Nothing analysed yet')
        }
      />
    </div>
  )
}

export default OverviewStats
