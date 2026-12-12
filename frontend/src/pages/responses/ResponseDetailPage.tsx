import { Link2, Mail, QrCode, SearchX, Trash2, User } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/common/PageHeader'
import { AnswerList } from '@/components/responses/AnswerList'
import { formatDateTime } from '@/components/responses/format'
import { SentimentPanel } from '@/components/responses/SentimentPanel'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { GlassCard } from '@/components/ui/GlassCard'
import { PageWrapper } from '@/components/ui/PageWrapper'
import { useDeleteResponse, useIsStuckPending, useReanalyzeResponse, useResponse } from '@/hooks/useResponses'
import { getErrorMessage, getErrorStatus } from '@/lib/api'

export default function ResponseDetailPage() {
  const params = useParams<{ id: string }>()
  const responseId = Number(params.id)
  const navigate = useNavigate()
  const { data: response, isLoading, error, refetch } = useResponse(responseId)
  const reanalyze = useReanalyzeResponse()
  const stuck = useIsStuckPending(response)
  const remove = useDeleteResponse()
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (isLoading) {
    return (
      <PageWrapper width="4xl">
        <LoadingState label="Loading response" />
      </PageWrapper>
    )
  }

  if (error || !response) {
    return (
      <PageWrapper width="4xl">
        {getErrorStatus(error) === 404 || !Number.isFinite(responseId) ? (
          <EmptyState
            icon={SearchX}
            title="Response not found"
            description="It may have been deleted, or it belongs to another account."
            action={
              <Button asChild variant="outline">
                <Link to="/forms">Back to forms</Link>
              </Button>
            }
          />
        ) : (
          <ErrorState error={error} onRetry={() => void refetch()} />
        )}
      </PageWrapper>
    )
  }

  const listPath = `/forms/${response.form_id}/responses`

  function handleReanalyze() {
    reanalyze.mutate(responseId, {
      onSuccess: () => toast.success('Re-analysis started'),
      onError: (err) => {
        // 409: an analysis is already running (not an error); show it and pick up the latest state.
        if (getErrorStatus(err) === 409) {
          toast.info('Analysis already in progress')
          void refetch()
        } else {
          toast.error(getErrorMessage(err))
        }
      },
    })
  }

  function handleDelete() {
    remove.mutate(responseId, {
      onSuccess: () => {
        setConfirmOpen(false)
        toast.success('Response deleted')
        navigate(listPath, { replace: true })
      },
      onError: (err) => toast.error(getErrorMessage(err)),
    })
  }

  return (
    <PageWrapper width="4xl">
      <PageHeader
        title="Response"
        description={`${response.form_title} · ${formatDateTime(response.submitted_at)}`}
        backTo={listPath}
        backLabel="All responses"
        actions={
          <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
            <Trash2 aria-hidden="true" />
            Delete
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <GlassCard hoverable={false} className="space-y-5">
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              {response.source === 'qr' ? (
                <QrCode className="size-4" aria-hidden="true" />
              ) : (
                <Link2 className="size-4" aria-hidden="true" />
              )}
              Via {response.source === 'qr' ? 'QR code' : 'link'}
            </span>
            {response.respondent_name && (
              <span className="inline-flex items-center gap-1.5">
                <User className="size-4" aria-hidden="true" />
                {response.respondent_name}
              </span>
            )}
            {response.respondent_email && (
              <a
                href={`mailto:${response.respondent_email}`}
                className="inline-flex items-center gap-1.5 hover:text-indigo-700"
              >
                <Mail className="size-4" aria-hidden="true" />
                {response.respondent_email}
              </a>
            )}
          </div>
          <h2 className="sr-only">Answers</h2>
          <AnswerList answers={response.answers} />
        </GlassCard>

        <GlassCard hoverable={false} className="h-fit">
          <SentimentPanel
            response={response}
            onReanalyze={handleReanalyze}
            reanalyzing={reanalyze.isPending}
            stuck={stuck}
          />
        </GlassCard>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this response?</DialogTitle>
            <DialogDescription>
              The answers and sentiment analysis will be removed permanently. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={handleDelete} disabled={remove.isPending}>
              {remove.isPending ? 'Deleting…' : 'Delete response'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageWrapper>
  )
}
