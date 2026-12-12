import type { LucideIcon } from 'lucide-react'
import { ChevronRight, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/common/PageHeader'
import { PageWrapper } from '@/components/ui/PageWrapper'
import { useAuth } from '@/hooks/useAuth'

function SettingsCard({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
}) {
  const headingId = `settings-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className="flex items-start gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <h2 id={headingId} className="text-base font-semibold text-foreground">
            {title}
          </h2>
          {children}
        </div>
      </div>
    </section>
  )
}

function formatJoined(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

export default function SettingsPage() {
  const { user } = useAuth()

  return (
    <PageWrapper width="4xl">
      <PageHeader title="Settings" description="Your account and how FeedbackHub handles feedback data." />

      <SettingsCard icon={UserRound} title="Account">
        {user ? (
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-muted-foreground">Name</dt>
            <dd className="text-foreground">{user.full_name || '—'}</dd>
            <dt className="text-muted-foreground">Email</dt>
            <dd className="break-all text-foreground">{user.email}</dd>
            <dt className="text-muted-foreground">Member since</dt>
            <dd className="text-foreground">{formatJoined(user.created_at)}</dd>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Loading your account…</p>
        )}
        <Link
          to="/profile"
          className="inline-flex items-center gap-1 pt-2 text-sm font-medium text-indigo-700 hover:text-indigo-800 hover:underline"
        >
          Edit profile and password
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </SettingsCard>

      <SettingsCard icon={Sparkles} title="AI sentiment analysis">
        <p className="text-sm text-muted-foreground">
          Responses with written feedback are analysed by Claude; ratings-only responses are classified from the
          score.
        </p>
        <p className="text-sm text-muted-foreground">
          Each analysed response gets a sentiment (positive, neutral, mixed or negative), a one-line summary and up to
          five key topics.
        </p>
      </SettingsCard>

      <SettingsCard icon={ShieldCheck} title="Your data">
        <p className="text-sm text-muted-foreground">
          We store a salted hash of IP addresses, never the raw IP.
        </p>
        <p className="text-sm text-muted-foreground">
          Contact details are collected only on forms where you turn them on. Deleting a form also deletes all of
          its responses.
        </p>
      </SettingsCard>
    </PageWrapper>
  )
}
