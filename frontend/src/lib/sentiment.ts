import type { SentimentLabel } from '@/types/api'

export const SENTIMENT_LABEL_TEXT: Record<SentimentLabel, string> = {
  positive: 'Positive',
  neutral: 'Neutral',
  negative: 'Negative',
  mixed: 'Mixed',
}

/** Tailwind classes per label (badge pill + legend dot). */
export const SENTIMENT_STYLES: Record<SentimentLabel, { badge: string; dot: string }> = {
  positive: { badge: 'bg-green-50 text-green-700 ring-green-600/20', dot: 'bg-green-500' },
  neutral: { badge: 'bg-slate-100 text-slate-700 ring-slate-500/20', dot: 'bg-slate-400' },
  negative: { badge: 'bg-red-50 text-red-700 ring-red-600/20', dot: 'bg-red-500' },
  mixed: { badge: 'bg-amber-50 text-amber-800 ring-amber-600/20', dot: 'bg-amber-500' },
}

/** Hex colours matching the badge palette, for Recharts series. */
export const SENTIMENT_CHART_COLORS: Record<SentimentLabel, string> = {
  positive: '#22c55e',
  neutral: '#94a3b8',
  negative: '#ef4444',
  mixed: '#f59e0b',
}
