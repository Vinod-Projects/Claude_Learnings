import { RotateCw, TriangleExclamationPoint } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'

export interface ErrorStateProps {
  title?: string
  /** Error from a query/mutation; its message is extracted with getErrorMessage. */
  error?: unknown
  /** Explicit message (wins over `error`). */
  message?: string
  onRetry?: () => void
  className?: string
}

export function ErrorState({
  title = 'Something went wrong',
  error,
  message,
  onRetry,
  className,
}: ErrorStateProps) {
  const text = message ?? (error !== undefined ? getErrorMessage(error) : 'Please try again.')
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/60 px-6 py-12 text-center',
        className,
      )}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-red-100 text-red-600">
        <TriangleExclamationPoint className="size-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{text}</p>
      {onRetry && (
        <Button variant="outline" className="mt-6" onClick={onRetry}>
          <RotateCw aria-hidden="true" />
          Try again
        </Button>
      )}
    </div>
  )
}

export default ErrorState
