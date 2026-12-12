import { Clock, RefreshCw, Sparkles } from 'lucide-react'
import { SentimentBadge } from '@/components/common/SentimentBadge'
import { formatDateTime, formatScore } from '@/components/responses/format'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { ResponseDetail } from '@/types/api'

export interface SentimentPanelProps {
  response: ResponseDetail
  onReanalyze: () => void
  reanalyzing: boolean
  /** Pending for so long that the analysis is probably stuck (see useIsStuckPending). */
  stuck?: boolean
}

function ScoreBar({ score }: { score: number }) {
  const clamped = Math.max(-1, Math.min(1, score))
  const percent = ((clamped + 1) / 2) * 100
  const color = clamped > 0.2 ? 'fill-green-500' : clamped < -0.2 ? 'fill-red-500' : 'fill-slate-500'
  const barStart = Math.min(50, percent)
  const barWidth = Math.abs(percent - 50)
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Score</span>
        <span className="font-semibold text-foreground tabular-nums">{formatScore(clamped)}</span>
      </div>
      <div
        role="meter"
        aria-label="Sentiment score"
        aria-valuemin={-1}
        aria-valuemax={1}
        aria-valuenow={clamped}
        aria-valuetext={formatScore(clamped)}
        className="h-2.5 overflow-hidden rounded-full bg-gradient-to-r from-red-100 via-slate-100 to-green-100"
      >
        <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="block size-full" aria-hidden="true">
          <rect x={barStart} y={0} width={barWidth} height={10} className={cn('opacity-80', color)} />
          <rect x={49.75} y={0} width={0.5} height={10} className="fill-slate-400" />
        </svg>
      </div>
      <div className="flex justify-between text-[11px] text-muted-foreground" aria-hidden="true">
        <span>−1</span>
        <span>0</span>
        <span>+1</span>
      </div>
    </div>
  )
}

/** AI sentiment for one response: label, score, summary, topics, plus a re-analyze action. */
export function SentimentPanel({ response, onReanalyze, reanalyzing, stuck = false }: SentimentPanelProps) {
  // A stuck analysis is no longer shown as "in progress": no spinner, and Re-analyze is enabled.
  const pending = response.sentiment_status === 'pending' && !stuck
  const delayed = response.sentiment_status === 'pending' && stuck
  return (
    <section aria-labelledby="sentiment-heading" className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="sentiment-heading" className="flex items-center gap-2 text-base font-semibold">
          <Sparkles className="size-4 text-indigo-600" aria-hidden="true" />
          AI sentiment
        </h2>
        {delayed ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-amber-800 ring-1 ring-amber-600/20 ring-inset">
            <Clock className="size-3" aria-hidden="true" />
            Delayed
          </span>
        ) : (
          <SentimentBadge label={response.sentiment_label} status={response.sentiment_status} />
        )}
      </div>

      {response.sentiment_score != null && <ScoreBar score={response.sentiment_score} />}

      {response.sentiment_summary && (
        <p className="rounded-xl bg-muted/50 px-3 py-2 text-sm text-foreground">{response.sentiment_summary}</p>
      )}

      {response.key_topics && response.key_topics.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium text-muted-foreground">Topics</h3>
          <ul className="flex flex-wrap gap-1.5">
            {response.key_topics.map((topic) => (
              <li key={topic} className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs text-violet-700 ring-1 ring-violet-600/15 ring-inset">
                {topic}
              </li>
            ))}
          </ul>
        </div>
      )}

      {response.sentiment_status === 'skipped' && (
        <p className="text-sm text-muted-foreground">
          No written feedback to analyze{response.sentiment_label ? '; the label is based on the score.' : '.'}
        </p>
      )}
      {response.sentiment_status === 'failed' && (
        <p className="text-sm text-muted-foreground">The analysis did not finish. You can try again.</p>
      )}
      {pending && <p className="text-sm text-muted-foreground">Analysis in progress… this usually takes a few seconds.</p>}
      {delayed && (
        <p role="status" className="text-sm text-amber-800">
          Analysis is taking longer than usual — try Re-analyze.
        </p>
      )}

      {response.analyzed_at && (
        <p className="text-xs text-muted-foreground">Analyzed {formatDateTime(response.analyzed_at)}</p>
      )}

      <Button variant="outline" onClick={onReanalyze} disabled={pending || reanalyzing} className="w-full">
        <RefreshCw className={cn(reanalyzing || pending ? 'animate-spin' : '')} aria-hidden="true" />
        {pending || reanalyzing ? 'Analyzing…' : 'Re-analyze'}
      </Button>
    </section>
  )
}

export default SentimentPanel
