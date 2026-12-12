import { motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface PageWrapperProps {
  children: ReactNode
  className?: string
  /** Max content width (default "6xl"). Use "full" for edge-to-edge pages. */
  width?: 'md' | 'lg' | '2xl' | '4xl' | '6xl' | 'full'
}

const widthClass = {
  md: 'max-w-md',
  lg: 'max-w-lg',
  '2xl': 'max-w-2xl',
  '4xl': 'max-w-4xl',
  '6xl': 'max-w-6xl',
  full: 'max-w-none',
} as const

/** Wrap every page: fades the content in and centres it with consistent spacing. */
export function PageWrapper({ children, className, width = '6xl' }: PageWrapperProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className={cn('mx-auto w-full space-y-6', widthClass[width], className)}
    >
      {children}
    </motion.div>
  )
}

export default PageWrapper
