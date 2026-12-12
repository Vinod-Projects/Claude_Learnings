import { LoaderCircle } from 'lucide-react'
import { SENTIMENT_LABEL_TEXT, SENTIMENT_STYLES } from '@/lib/sentiment'
import { cn } from '@/lib/utils'
import type { SentimentLabel, SentimentStatus } from '@/types/api'

export interface SentimentBadgeProps {
  /** Sentiment label; only meaningful when status is "completed". */
  label: SentimentLabel | null | undefined
  /** Analysis status (default "completed"). */
  status?: SentimentStatus
  /** Optional score (-1..1) shown after the label when `showScore` is set. */
  score?: number | null
  showScore?: boolean
  className?: string
}

const MUTED = 'bg-muted text-muted-foreground ring-border'
const BASE =
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset'

/** Sentiment pill aware of both the label and the analysis status. */
export function SentimentBadge({
  label,
  status = 'completed',
  score,
  showScore = false,
  className,
}: SentimentBadgeProps) {
  if (status === 'pending') {
    return (
      <span className={cn(BASE, 'bg-indigo-50 text-indigo-700 ring-indigo-600/20', className)} role="status">
        <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
        Analyzing
      </span>
    )
  }

  if (status === 'failed') {
    return (
      <span className={cn(BASE, MUTED, className)} title="Sentiment analysis failed">
        Analysis failed
      </span>
    )
  }

  if (status === 'skipped' || !label) {
    return (
      <span className={cn(BASE, MUTED, className)} title="No text to analyze">
        Not analyzed
      </span>
    )
  }

  const style = SENTIMENT_STYLES[label]
  return (
    <span className={cn(BASE, style.badge, className)}>
      <span className={cn('size-1.5 rounded-full', style.dot)} aria-hidden="true" />
      {SENTIMENT_LABEL_TEXT[label]}
      {showScore && score != null && (
        <span className="tabular-nums opacity-70">{score > 0 ? '+' : ''}{score.toFixed(2)}</span>
      )}
    </span>
  )
}

export default SentimentBadge
