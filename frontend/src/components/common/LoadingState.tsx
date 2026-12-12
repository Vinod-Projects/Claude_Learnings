import { LoaderCircle } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export interface LoadingStateProps {
  /** "spinner" (default) for small areas/pages, "skeleton" for lists/tables. */
  variant?: 'spinner' | 'skeleton'
  /** Skeleton rows (default 3). */
  rows?: number
  label?: string
  /** Fill the viewport (used for route-level loading). */
  fullScreen?: boolean
  className?: string
}

export function LoadingState({
  variant = 'spinner',
  rows = 3,
  label = 'Loading…',
  fullScreen = false,
  className,
}: LoadingStateProps) {
  if (variant === 'skeleton') {
    return (
      <div className={cn('space-y-3', className)} aria-busy="true" aria-label={label}>
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted-foreground',
        fullScreen && 'min-h-screen',
        className,
      )}
    >
      <LoaderCircle className="size-6 animate-spin text-indigo-600" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export default LoadingState
