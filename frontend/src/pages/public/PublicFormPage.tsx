import { CircleSlash, LoaderCircle, SearchX, TriangleAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ContactFields, type ContactValue } from '@/components/public/ContactFields'
import { PublicMessage, PublicShell } from '@/components/public/PublicShell'
import { QuestionField } from '@/components/public/QuestionField'
import {
  buildAnswerPayload,
  isValidEmail,
  validateAnswers,
  type AnswerState,
  type AnswerValue,
} from '@/components/public/answers'
import { SubmitFeedbackButton } from '@/components/public/SubmitFeedbackButton'
import { useSubmitResponse, usePublicForm } from '@/hooks/useResponses'
import { getErrorMessage, getErrorStatus } from '@/lib/api'
import type { PublicForm } from '@/types/api'

export interface ThanksState {
  thankYouMessage: string
  formTitle: string
}

const CLOSED_TEXT = 'This form is no longer accepting responses'

function FormBody({ form, publicId }: { form: PublicForm; publicId: string }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const submit = useSubmitResponse(publicId)

  const [answers, setAnswers] = useState<AnswerState>({})
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [contact, setContact] = useState<ContactValue>({ name: '', email: '' })
  const [emailError, setEmailError] = useState<string>()
  const [website, setWebsite] = useState('')
  const [submitError, setSubmitError] = useState<string>()
  const [closed, setClosed] = useState(false)

  function setAnswer(questionId: number, value: AnswerValue) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }))
    if (errors[questionId]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[questionId]
        return next
      })
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError(undefined)

    const nextErrors = validateAnswers(form.questions, answers)
    const payload = buildAnswerPayload(form.questions, answers)
    const contactEmail = contact.email.trim()
    const badEmail = form.collect_contact && contactEmail !== '' && !isValidEmail(contactEmail)
    setErrors(nextErrors)
    setEmailError(badEmail ? 'Please enter a valid email address.' : undefined)

    const firstInvalid = form.questions.find((q) => nextErrors[q.id])
    if (firstInvalid || badEmail) {
      const target = firstInvalid ? `q-${firstInvalid.id}-label` : 'respondent-email'
      document.getElementById(target)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
      return
    }
    if (payload.length === 0) {
      setSubmitError('Please answer at least one question.')
      return
    }

    try {
      const result = await submit.mutateAsync({
        answers: payload,
        source: searchParams.get('src') === 'qr' ? 'qr' : 'link',
        website,
        ...(form.collect_contact
          ? { respondent_name: contact.name.trim() || null, respondent_email: contactEmail || null }
          : {}),
      })
      const state: ThanksState = { thankYouMessage: result.thank_you_message, formTitle: form.title }
      navigate(`/f/${publicId}/thanks`, { replace: true, state })
    } catch (err) {
      const status = getErrorStatus(err)
      if (status === 410) setClosed(true)
      else if (status === 429)
        setSubmitError("You've sent several responses in a short time. Please wait a minute and try again.")
      else setSubmitError(getErrorMessage(err))
    }
  }

  if (closed) {
    return <PublicMessage icon={<CircleSlash className="size-7" aria-hidden="true" />} title={CLOSED_TEXT} />
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-6">
      <header className="space-y-2 px-1">
        <h1 className="text-2xl font-semibold tracking-tight text-balance text-foreground">{form.title}</h1>
        {form.description && <p className="text-base text-slate-600">{form.description}</p>}
      </header>

      <div className="space-y-8 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
        {form.questions.map((question, index) => (
          <QuestionField
            key={question.id}
            question={question}
            index={index}
            value={answers[question.id]}
            onChange={(value) => setAnswer(question.id, value)}
            error={errors[question.id]}
          />
        ))}

        {form.collect_contact && (
          <ContactFields value={contact} onChange={setContact} emailError={emailError} />
        )}

        {/* Honeypot: invisible to people and assistive tech; bots that fill it are discarded. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden" data-testid="honeypot">
          <label htmlFor="website">Website</label>
          <input
            id="website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>
      </div>

      {submitError && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {submitError}
        </div>
      )}
      {Object.keys(errors).length > 0 && (
        <p role="alert" className="sr-only">
          Please answer the required questions.
        </p>
      )}

      <SubmitFeedbackButton type="submit" sending={submit.isPending} />
    </form>
  )
}

export default function PublicFormPage() {
  const { publicId = '' } = useParams<{ publicId: string }>()
  const { data: form, isLoading, error } = usePublicForm(publicId)

  let content
  if (isLoading) {
    content = (
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 py-24 text-muted-foreground">
        <h1 className="sr-only">Feedback form</h1>
        <LoaderCircle className="size-7 animate-spin text-indigo-600" aria-hidden="true" />
        <span>Loading form…</span>
      </div>
    )
  } else if (error || !form) {
    const status = getErrorStatus(error)
    if (status === 404) {
      content = (
        <PublicMessage icon={<SearchX className="size-7" aria-hidden="true" />} title="Form not found">
          Check the link or scan the QR code again.
        </PublicMessage>
      )
    } else if (status === 410) {
      content = (
        <PublicMessage icon={<CircleSlash className="size-7" aria-hidden="true" />} title={CLOSED_TEXT}>
          Thanks for stopping by.
        </PublicMessage>
      )
    } else {
      content = (
        <PublicMessage icon={<TriangleAlert className="size-7" aria-hidden="true" />} title="Couldn't load this form">
          {/* 429: shows the backend's "Too many requests…" detail (getErrorMessage has a fallback). */}
          {getErrorMessage(error)}
        </PublicMessage>
      )
    }
  } else {
    content = <FormBody form={form} publicId={publicId} />
  }

  return <PublicShell>{content}</PublicShell>
}
