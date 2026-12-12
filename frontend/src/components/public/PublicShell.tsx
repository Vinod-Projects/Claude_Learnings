import { MessageSquare } from 'lucide-react'
import type { ReactNode } from 'react'

/** Light, chrome-free wrapper for respondent pages (mobile-first, 375px+). */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-b from-indigo-50 via-white to-white">
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-6 pb-8 sm:pt-12">{children}</main>
      <footer className="pb-6 text-center text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <MessageSquare className="size-3.5 text-indigo-500" aria-hidden="true" />
          Powered by <span className="font-semibold text-slate-600">FeedbackHub</span>
        </span>
      </footer>
    </div>
  )
}

/** Centered status card (loading, not found, closed, errors). */
export function PublicMessage({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children?: ReactNode
}) {
  return (
    <div className="mt-10 rounded-3xl border border-slate-100 bg-white px-6 py-12 text-center shadow-sm">
      <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
        {icon}
      </div>
      <h1 className="text-xl font-semibold text-foreground">{title}</h1>
      {children && <div className="mt-2 text-sm text-muted-foreground">{children}</div>}
    </div>
  )
}

export default PublicShell
