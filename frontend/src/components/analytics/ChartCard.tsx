import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export interface ChartCardProps {
  title: string
  description?: ReactNode
  /** Right-aligned header content (e.g. a toggle). */
  action?: ReactNode
  loading?: boolean
  /** Height of the skeleton shown while loading. */
  skeletonClassName?: string
  className?: string
  children: ReactNode
}

/** Card shell shared by every dashboard chart: title, optional action, skeleton. */
export function ChartCard({
  title,
  description,
  action,
  loading = false,
  skeletonClassName = 'h-64',
  className,
  children,
}: ChartCardProps) {
  const headingId = `chart-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  return (
    <section
      aria-labelledby={headingId}
      aria-busy={loading || undefined}
      className={cn('flex flex-col rounded-2xl border border-border bg-card p-5 shadow-sm', className)}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-sm font-semibold text-foreground">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {loading ? <Skeleton className={cn('w-full rounded-xl', skeletonClassName)} /> : children}
    </section>
  )
}

export default ChartCard
