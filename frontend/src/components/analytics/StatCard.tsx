import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export interface StatCardProps {
  label: string
  value: ReactNode
  icon: LucideIcon
  /** Small line under the value (change %, band label, helper text). */
  footer?: ReactNode
  loading?: boolean
  className?: string
}

/** A single headline number. */
export function StatCard({ label, value, icon: Icon, footer, loading = false, className }: StatCardProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('rounded-2xl border border-border bg-card p-5 shadow-sm', className)}
      aria-busy={loading || undefined}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      {loading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-4 w-32" />
        </div>
      ) : (
        <>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground tabular-nums">{value}</p>
          {footer && <div className="mt-1 text-xs text-muted-foreground">{footer}</div>}
        </>
      )}
    </div>
  )
}

export default StatCard
