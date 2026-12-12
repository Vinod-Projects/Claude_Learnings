import { motion, type Variants } from 'framer-motion'
import { Children, isValidElement, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface AnimatedListProps {
  /** Give each child a stable `key` — it is reused for the animated wrapper. */
  children: ReactNode
  className?: string
  itemClassName?: string
  /** Delay between items in seconds (default 0.05). */
  stagger?: number
  /** Semantic list markup (ul/li) instead of divs. */
  as?: 'div' | 'ul'
}

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } },
}

/** Staggered fade-in list. Use for any list/grid of items (forms, responses, topics). */
export function AnimatedList({
  children,
  className,
  itemClassName,
  stagger = 0.05,
  as = 'div',
}: AnimatedListProps) {
  const Container = as === 'ul' ? motion.ul : motion.div
  const Item = as === 'ul' ? motion.li : motion.div
  const items = Children.toArray(children)

  return (
    <Container
      initial="hidden"
      animate="visible"
      variants={{ hidden: {}, visible: { transition: { staggerChildren: stagger } } }}
      className={className}
    >
      {items.map((child, i) => (
        <Item
          key={isValidElement(child) && child.key != null ? child.key : i}
          variants={itemVariants}
          className={cn(itemClassName)}
        >
          {child}
        </Item>
      ))}
    </Container>
  )
}

export default AnimatedList
