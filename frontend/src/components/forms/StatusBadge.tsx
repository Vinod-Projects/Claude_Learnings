import { cn } from '@/lib/utils'

export interface StatusBadgeProps {
  active: boolean
  className?: string
}

/** Active / Paused pill for a form. */
export function StatusBadge({ active, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        active ? 'bg-green-50 text-green-700 ring-green-600/20' : 'bg-slate-100 text-slate-600 ring-slate-500/20',
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', active ? 'bg-green-500' : 'bg-slate-400')} aria-hidden="true" />
      {active ? 'Active' : 'Paused'}
    </span>
  )
}

export default StatusBadge
