import { ChevronRight, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ResponseSummary } from '@/types/api'

export interface RecentNegativeListProps {
  items: ResponseSummary[]
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** Latest negative responses with an excerpt and a link to the full response. */
export function RecentNegativeList({ items }: RecentNegativeListProps) {
  if (items.length === 0) {
    return (
      <p className="rounded-xl bg-green-50 px-4 py-6 text-center text-sm text-green-800">
        No negative feedback in this period. Nice work!
      </p>
    )
  }
  return (
    <ul className="-mx-2 divide-y divide-border">
      {items.map((item) => {
        const text = item.excerpt || item.sentiment_summary || 'No written feedback'
        return (
          <li key={item.id}>
            <Link
              to={`/responses/${item.id}`}
              className="group flex items-start gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
            >
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-red-500" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm text-foreground">{text}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  <span className="font-medium text-slate-600">{item.form_title}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={item.submitted_at}>{formatWhen(item.submitted_at)}</time>
                  {item.rating !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Star className="size-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                        {item.rating}
                        <span className="sr-only">out of 5</span>
                      </span>
                    </>
                  )}
                </span>
              </span>
              <ChevronRight
                className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
              <span className="sr-only">View response</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export default RecentNegativeList
