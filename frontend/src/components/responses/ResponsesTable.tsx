import { Link2, QrCode, Star } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { SentimentBadge } from '@/components/common/SentimentBadge'
import { formatDateTime } from '@/components/responses/format'
import type { ResponseSummary } from '@/types/api'

export interface ResponsesTableProps {
  items: ResponseSummary[]
}

function ScoreCell({ item }: { item: ResponseSummary }) {
  if (item.rating == null && item.nps == null) return <span className="text-muted-foreground">—</span>
  return (
    <div className="flex flex-col gap-0.5 text-sm tabular-nums">
      {item.rating != null && (
        <span className="inline-flex items-center gap-1" aria-label={`Rating ${item.rating} of 5`}>
          <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
          {item.rating}/5
        </span>
      )}
      {item.nps != null && <span className="text-muted-foreground">NPS {item.nps}</span>}
    </div>
  )
}

function SourceCell({ source }: { source: ResponseSummary['source'] }) {
  if (source === 'qr')
    return (
      <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
        <QrCode className="size-3.5" aria-hidden="true" /> QR
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <Link2 className="size-3.5" aria-hidden="true" /> Link
    </span>
  )
}

/** Responses list. Whole row is clickable; the date cell is a real link for keyboard users. */
export function ResponsesTable({ items }: ResponsesTableProps) {
  const navigate = useNavigate()
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-white/80">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-border bg-muted/40 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-3">Date</th>
            <th scope="col" className="px-4 py-3">Score</th>
            <th scope="col" className="px-4 py-3">Feedback</th>
            <th scope="col" className="px-4 py-3">Sentiment</th>
            <th scope="col" className="px-4 py-3">Source</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((item) => (
            <tr
              key={item.id}
              onClick={() => navigate(`/responses/${item.id}`)}
              className="cursor-pointer transition-colors hover:bg-indigo-50/50"
            >
              <td className="px-4 py-3 align-top whitespace-nowrap">
                <Link
                  to={`/responses/${item.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="font-medium text-foreground hover:text-indigo-700 focus-visible:underline focus-visible:outline-none"
                >
                  {formatDateTime(item.submitted_at)}
                </Link>
                {item.respondent_name && (
                  <div className="text-xs text-muted-foreground">{item.respondent_name}</div>
                )}
              </td>
              <td className="px-4 py-3 align-top">
                <ScoreCell item={item} />
              </td>
              <td className="max-w-md px-4 py-3 align-top">
                {item.excerpt ? (
                  <p className="line-clamp-2 text-foreground">{item.excerpt}</p>
                ) : (
                  <span className="text-muted-foreground italic">No written feedback</span>
                )}
                {item.sentiment_summary && (
                  <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{item.sentiment_summary}</p>
                )}
              </td>
              <td className="px-4 py-3 align-top">
                <SentimentBadge label={item.sentiment_label} status={item.sentiment_status} />
              </td>
              <td className="px-4 py-3 align-top">
                <SourceCell source={item.source} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default ResponsesTable
