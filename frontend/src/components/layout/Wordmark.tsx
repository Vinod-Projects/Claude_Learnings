import { MessageSquare } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export function Wordmark({ to = '/dashboard', className }: { to?: string; className?: string }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
        <MessageSquare className="size-4" aria-hidden="true" />
      </span>
      <span className="text-lg text-foreground">FeedbackHub</span>
    </Link>
  )
}

export default Wordmark
