import { ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '@/components/common/PageHeader'
import { LIMITS } from '@/components/forms/builderState'
import { TemplatePicker } from '@/components/forms/TemplatePicker'
import { FORM_TEMPLATES } from '@/components/forms/templates'
import { GlassCard } from '@/components/ui/GlassCard'
import { GradientButton } from '@/components/ui/GradientButton'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageWrapper } from '@/components/ui/PageWrapper'
import { useCreateForm } from '@/hooks/useForms'
import { getErrorMessage } from '@/lib/api'
import type { FormTemplate } from '@/types/api'

function defaultTitle(template: FormTemplate): string {
  return FORM_TEMPLATES.find((t) => t.id === template)?.defaultTitle ?? ''
}

export default function NewFormPage() {
  const navigate = useNavigate()
  const createMutation = useCreateForm()
  const [template, setTemplate] = useState<FormTemplate>('blank')
  const [title, setTitle] = useState(defaultTitle('blank'))
  const [titleTouched, setTitleTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectTemplate = (next: FormTemplate) => {
    setTemplate(next)
    // Suggest a title until the user types their own.
    if (!titleTouched) setTitle(defaultTitle(next))
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) {
      setError('Give your form a title')
      return
    }
    setError(null)
    createMutation.mutate(
      { title: trimmed, template },
      {
        onSuccess: (form) => {
          toast.success('Form created')
          navigate(`/forms/${form.id}/edit`)
        },
        onError: (err) => {
          const message = getErrorMessage(err, 'Could not create the form.')
          setError(message)
          toast.error(message)
        },
      },
    )
  }

  return (
    <PageWrapper>
      <PageHeader
        title="New form"
        description="Start from a template. You can change every question afterwards."
        backTo="/forms"
        backLabel="All forms"
      />

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <section aria-labelledby="template-heading" className="space-y-3">
          <h2 id="template-heading" className="text-sm font-semibold text-slate-700">
            1. Choose a template
          </h2>
          <TemplatePicker value={template} onChange={selectTemplate} />
        </section>

        <GlassCard hoverable={false} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="form-title" className="text-sm font-semibold text-slate-700">
              2. Name your form
            </Label>
            <Input
              id="form-title"
              value={title}
              maxLength={LIMITS.title}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? 'form-title-error' : undefined}
              onChange={(e) => {
                setTitle(e.target.value)
                setTitleTouched(true)
              }}
              placeholder="e.g. How was your visit?"
              className="h-10 text-base"
            />
            {error && (
              <p id="form-title-error" role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
          </div>
          <div className="flex justify-end">
            <GradientButton type="submit" loading={createMutation.isPending}>
              Create form <ArrowRight aria-hidden="true" />
            </GradientButton>
          </div>
        </GlassCard>
      </form>
    </PageWrapper>
  )
}
