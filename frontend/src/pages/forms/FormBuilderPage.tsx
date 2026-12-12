import { Check, Inbox, QrCode, Save } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/common/PageHeader'
import {
  addQuestion,
  canAddQuestion,
  fromForm,
  hasErrors,
  isDirty,
  MAX_QUESTIONS,
  serverErrorsFromResponse,
  toUpdateRequest,
  validateBuilder,
  type BuilderErrors,
  type BuilderState,
} from '@/components/forms/builderState'
import { FormPreview } from '@/components/forms/FormPreview'
import { FormSettingsPanel } from '@/components/forms/FormSettingsPanel'
import { QuestionList } from '@/components/forms/QuestionList'
import { QuestionTypeMenu } from '@/components/forms/QuestionTypeMenu'
import { StatusBadge } from '@/components/forms/StatusBadge'
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog'
import { useUnsavedChangesWarning } from '@/components/forms/useUnsavedChangesWarning'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/GlassCard'
import { GradientButton } from '@/components/ui/GradientButton'
import { PageWrapper } from '@/components/ui/PageWrapper'
import { useForm, useUpdateForm } from '@/hooks/useForms'
import { getErrorMessage, getErrorStatus } from '@/lib/api'
import type { Form, QuestionType } from '@/types/api'

const NO_ERRORS: BuilderErrors = { settings: {}, questions: {} }

export default function FormBuilderPage() {
  const { id } = useParams<{ id: string }>()
  const formId = Number(id)
  const { data: form, isPending, isError, error, refetch } = useForm(Number.isFinite(formId) ? formId : undefined)

  if (!Number.isFinite(formId) || formId <= 0) {
    return (
      <PageWrapper>
        <ErrorState title="Form not found" message="This form does not exist." />
      </PageWrapper>
    )
  }
  if (isPending) return <LoadingState label="Loading form" />
  if (isError) {
    const notFound = getErrorStatus(error) === 404
    return (
      <PageWrapper>
        <PageHeader title="Edit form" backTo="/forms" backLabel="All forms" />
        <ErrorState
          title={notFound ? 'Form not found' : 'Could not load the form'}
          message={notFound ? 'It may have been deleted.' : undefined}
          error={error}
          onRetry={notFound ? undefined : () => void refetch()}
        />
      </PageWrapper>
    )
  }
  // Keyed by id so switching forms resets the editor state.
  return <FormBuilder key={form.id} form={form} />
}

interface FormBuilderProps {
  form: Form
}

export function FormBuilder({ form }: FormBuilderProps) {
  const updateMutation = useUpdateForm(form.id)
  const [saved, setSaved] = useState<BuilderState>(() => fromForm(form))
  const [state, setState] = useState<BuilderState>(saved)
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [showValidation, setShowValidation] = useState(false)
  const [serverErrors, setServerErrors] = useState<BuilderErrors | null>(null)

  const dirty = isDirty(state, saved)
  const leaveBlocker = useUnsavedChangesWarning(dirty && !updateMutation.isPending)

  const clientErrors = useMemo(() => validateBuilder(state), [state])
  const errors: BuilderErrors = serverErrors ?? (showValidation ? clientErrors : NO_ERRORS)

  const update = (next: BuilderState) => {
    setState(next)
    setServerErrors(null)
  }

  const handleAddQuestion = (type: QuestionType) => {
    const questions = addQuestion(state.questions, type)
    if (questions === state.questions) return
    update({ ...state, questions })
    setExpandedKey(questions[questions.length - 1].key)
  }

  const handleSave = () => {
    if (hasErrors(clientErrors)) {
      setShowValidation(true)
      const firstBad = state.questions.find((q) => clientErrors.questions[q.key])
      if (firstBad) setExpandedKey(firstBad.key)
      toast.error('Please fix the highlighted fields before saving.')
      return
    }
    updateMutation.mutate(toUpdateRequest(state), {
      onSuccess: (updated) => {
        const next = fromForm(updated)
        // Keep the same question open (new questions get new keys once they have ids).
        const openIndex = state.questions.findIndex((q) => q.key === expandedKey)
        setSaved(next)
        setState(next)
        setExpandedKey(openIndex >= 0 ? (next.questions[openIndex]?.key ?? null) : null)
        setShowValidation(false)
        setServerErrors(null)
        toast.success('Form saved')
      },
      onError: (err) => {
        const mapped = serverErrorsFromResponse(err, state)
        if (mapped) {
          setServerErrors(mapped)
          const firstBad = state.questions.find((q) => mapped.questions[q.key])
          if (firstBad) setExpandedKey(firstBad.key)
        }
        toast.error(getErrorMessage(err, 'Could not save the form.'))
      },
    })
  }


  return (
    <PageWrapper width="full" className="max-w-7xl">
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <span className="truncate">{saved.settings.title || 'Untitled form'}</span>
            <StatusBadge active={saved.settings.is_active} />
          </span>
        }
        description={
          dirty ? (
            <span className="text-amber-700">You have unsaved changes</span>
          ) : (
            'All changes saved'
          )
        }
        backTo="/forms"
        backLabel="All forms"
        actions={
          <>
            <Button asChild variant="outline">
              <Link to={`/forms/${form.id}/share`}>
                <QrCode aria-hidden="true" /> Share
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={`/forms/${form.id}/responses`}>
                <Inbox aria-hidden="true" /> Responses
              </Link>
            </Button>
            <GradientButton onClick={handleSave} loading={updateMutation.isPending} disabled={!dirty}>
              {dirty ? <Save aria-hidden="true" /> : <Check aria-hidden="true" />}
              {dirty ? 'Save changes' : 'Saved'}
            </GradientButton>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <GlassCard hoverable={false}>
            <h2 className="mb-4 text-base font-semibold">Settings</h2>
            <FormSettingsPanel
              settings={state.settings}
              onChange={(settings) => update({ ...state, settings })}
              errors={errors.settings}
            />
          </GlassCard>

          <GlassCard hoverable={false}>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-base font-semibold">Questions</h2>
              <span className="text-sm text-muted-foreground">
                {state.questions.length}/{MAX_QUESTIONS}
              </span>
            </div>
            <QuestionList
              questions={state.questions}
              onChange={(questions) => update({ ...state, questions })}
              errors={errors.questions}
              expandedKey={expandedKey}
              onExpandedChange={setExpandedKey}
            />
            {errors.settings.questions && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {errors.settings.questions}
              </p>
            )}
            <div className="mt-4">
              <QuestionTypeMenu onSelect={handleAddQuestion} disabled={!canAddQuestion(state.questions)} />
              {!canAddQuestion(state.questions) && (
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  Forms can have up to {MAX_QUESTIONS} questions.
                </p>
              )}
            </div>
          </GlassCard>
        </div>

        <aside className="lg:sticky lg:top-6" aria-label="Live preview">
          <FormPreview
            title={state.settings.title}
            description={state.settings.description}
            thankYouMessage={state.settings.thank_you_message}
            collectContact={state.settings.collect_contact}
            questions={state.questions}
          />
        </aside>
      </div>

      <UnsavedChangesDialog blocker={leaveBlocker} />
    </PageWrapper>
  )
}
