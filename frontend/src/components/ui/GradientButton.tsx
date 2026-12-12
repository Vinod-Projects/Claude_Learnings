import { motion, type HTMLMotionProps } from 'framer-motion'
import { LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface GradientButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children?: ReactNode
  /** Show a spinner and disable the button. */
  loading?: boolean
  size?: 'sm' | 'md' | 'lg'
  /** Stretch to the container width. */
  fullWidth?: boolean
}

const sizeClass = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-5 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2',
} as const

/** Primary call-to-action button: indigo → violet gradient with hover/tap motion. */
export function GradientButton({
  className,
  children,
  loading = false,
  disabled,
  size = 'md',
  fullWidth = false,
  type = 'button',
  ...props
}: GradientButtonProps) {
  const isDisabled = disabled || loading
  return (
    <motion.button
      type={type}
      whileHover={isDisabled ? undefined : { scale: 1.02, y: -1 }}
      whileTap={isDisabled ? undefined : { scale: 0.98 }}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold whitespace-nowrap text-white',
        'bg-gradient-to-r from-indigo-600 to-violet-600 shadow-sm shadow-indigo-500/20',
        'transition-shadow outline-none hover:shadow-md hover:shadow-indigo-500/30',
        'focus-visible:ring-3 focus-visible:ring-ring/50',
        'disabled:pointer-events-none disabled:opacity-60',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
        sizeClass[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading && <LoaderCircle className="animate-spin" aria-hidden="true" />}
      {children}
    </motion.button>
  )
}

export default GradientButton
