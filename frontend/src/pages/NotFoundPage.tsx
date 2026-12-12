import { SearchX } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { EmptyState } from '@/components/common/EmptyState'
import { GradientButton } from '@/components/ui/GradientButton'
import { PageWrapper } from '@/components/ui/PageWrapper'

export default function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <PageWrapper width="lg">
        <EmptyState
          icon={SearchX}
          title="Page not found"
          description="The page you are looking for does not exist or has moved."
          action={<GradientButton onClick={() => navigate('/')}>Go to dashboard</GradientButton>}
        />
      </PageWrapper>
    </div>
  )
}
