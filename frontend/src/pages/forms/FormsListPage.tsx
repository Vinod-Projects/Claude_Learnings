import { FilePlus2, Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/common/PageHeader'
import { DeleteFormDialog } from '@/components/forms/DeleteFormDialog'
import { FormCard } from '@/components/forms/FormCard'
import { AnimatedList } from '@/components/ui/AnimatedList'
import { GradientButton } from '@/components/ui/GradientButton'
import { PageWrapper } from '@/components/ui/PageWrapper'
import { useDeleteForm, useDuplicateForm, useForms } from '@/hooks/useForms'
import { getErrorMessage } from '@/lib/api'
import type { FormSummary } from '@/types/api'

export default function FormsListPage() {
  const navigate = useNavigate()
  const { data: forms, isPending, isError, error, refetch } = useForms()
  const duplicateMutation = useDuplicateForm()
  const deleteMutation = useDeleteForm()
  const [toDelete, setToDelete] = useState<FormSummary | null>(null)

  const goToNew = () => navigate('/forms/new')

  const handleDuplicate = (form: FormSummary) => {
    duplicateMutation.mutate(form.id, {
      onSuccess: (copy) => toast.success(`Created “${copy.title}”`),
      onError: (err) => toast.error(getErrorMessage(err, 'Could not duplicate the form.')),
    })
  }

  const handleDelete = () => {
    if (!toDelete) return
    const form = toDelete
    deleteMutation.mutate(form.id, {
      onSuccess: () => {
        toast.success(`Deleted “${form.title}”`)
        setToDelete(null)
      },
      onError: (err) => toast.error(getErrorMessage(err, 'Could not delete the form.')),
    })
  }

  return (
    <PageWrapper>
      <PageHeader
        title="Forms"
        description="Build short feedback forms and share them with a link or QR code."
        actions={
          forms && forms.length > 0 ? (
            <GradientButton onClick={goToNew}>
              <Plus aria-hidden="true" /> New form
            </GradientButton>
          ) : undefined
        }
      />

      {isPending ? (
        <LoadingState variant="skeleton" rows={3} label="Loading forms" />
      ) : isError ? (
        <ErrorState title="Could not load your forms" error={error} onRetry={() => void refetch()} />
      ) : forms.length === 0 ? (
        <EmptyState
          icon={FilePlus2}
          title="No forms yet"
          description="Pick a template, tweak the questions and start collecting feedback in minutes."
          action={
            <GradientButton onClick={goToNew}>
              <Plus aria-hidden="true" /> Create your first form
            </GradientButton>
          }
        />
      ) : (
        <AnimatedList className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" itemClassName="h-full">
          {forms.map((form) => (
            <FormCard
              key={form.id}
              form={form}
              onDuplicate={handleDuplicate}
              onDelete={setToDelete}
              duplicating={duplicateMutation.isPending}
            />
          ))}
        </AnimatedList>
      )}

      <DeleteFormDialog
        formTitle={toDelete?.title ?? null}
        responseCount={toDelete?.response_count}
        loading={deleteMutation.isPending}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </PageWrapper>
  )
}
