import { motion, type HTMLMotionProps } from 'framer-motion'
import { cn } from '@/lib/utils'

export interface GlassCardProps extends HTMLMotionProps<'div'> {
  /** Lift slightly on hover (default true). Turn off for large static panels. */
  hoverable?: boolean
  /** Inner padding preset (default "md"). */
  padding?: 'none' | 'sm' | 'md' | 'lg'
}

const paddingClass = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
} as const

/**
 * Frosted card with fade-in and (optional) hover elevation.
 * Use for every card container (stat cards, form cards, panels).
 */
export function GlassCard({
  className,
  hoverable = true,
  padding = 'md',
  children,
  ...props
}: GlassCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      whileHover={hoverable ? { y: -3 } : undefined}
      className={cn(
        'rounded-2xl border border-white/60 bg-white/80 text-card-foreground shadow-sm ring-1 ring-black/5 backdrop-blur-lg transition-shadow',
        hoverable && 'hover:shadow-lg hover:shadow-indigo-500/5',
        paddingClass[padding],
        className,
      )}
      {...props}
    >
      {children}
    </motion.div>
  )
}

export default GlassCard
