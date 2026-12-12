import { CalendarDays, Mail } from 'lucide-react'
import { ChangePasswordForm } from '@/components/auth/ChangePasswordForm'
import { ProfileForm } from '@/components/auth/ProfileForm'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/common/PageHeader'
import { GlassCard } from '@/components/ui/GlassCard'
import { PageWrapper } from '@/components/ui/PageWrapper'
import { useAuth } from '@/hooks/useAuth'

function formatMemberSince(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

export default function ProfilePage() {
  const { user, setUser } = useAuth()

  if (!user) return <LoadingState />

  return (
    <PageWrapper width="2xl">
      <PageHeader title="Profile" description="Manage your account details and password." />

      <GlassCard hoverable={false} className="space-y-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 size-4 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="text-xs font-medium text-muted-foreground">Email</dt>
              <dd className="truncate text-sm font-medium">{user.email}</dd>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CalendarDays className="mt-0.5 size-4 text-muted-foreground" aria-hidden="true" />
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Member since</dt>
              <dd className="text-sm font-medium">{formatMemberSince(user.created_at)}</dd>
            </div>
          </div>
        </dl>
        <div className="border-t border-border pt-6">
          <h2 className="mb-4 text-base font-semibold">Personal details</h2>
          <ProfileForm user={user} onUpdated={setUser} />
        </div>
      </GlassCard>

      <GlassCard hoverable={false}>
        <h2 className="mb-1 text-base font-semibold">Change password</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Enter your current password, then choose a new one.
        </p>
        <ChangePasswordForm />
      </GlassCard>
    </PageWrapper>
  )
}
