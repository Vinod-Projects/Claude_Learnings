import { CircleCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { BuilderQuestion } from '@/components/forms/builderState'
import { ContactFields, type ContactValue } from '@/components/public/ContactFields'
import { QuestionField, type FieldQuestion } from '@/components/public/QuestionField'
import { SubmitFeedbackButton } from '@/components/public/SubmitFeedbackButton'
import type { AnswerValue } from '@/components/public/answers'
import { cn } from '@/lib/utils'

/** A builder draft question (saved or not), keyed by its stable client-side key. */
export type FormPreviewQuestion = Pick<BuilderQuestion, 'key' | 'type' | 'label' | 'help_text' | 'required' | 'options'>

export interface FormPreviewProps {
  title: string
  description?: string | null
  thankYouMessage: string
  collectContact: boolean
  questions: FormPreviewQuestion[]
  className?: string
}

/**
 * Adapter: builder draft → the shape the public QuestionField renders. Drafts may not have a
 * server id yet, so the client key (prefixed to keep element ids unique) stands in for it.
 */
function toFieldQuestion(q: FormPreviewQuestion): FieldQuestion {
  return {
    id: `preview-${q.key}`,
    type: q.type,
    label: q.label.trim() || 'Untitled question',
    help_text: q.help_text.trim() || null,
    required: q.required,
    options: q.options,
  }
}

/**
 * Live mobile preview of a form inside a phone frame. It renders the same components as the
 * public form page, so what the owner sees is what respondents get. Inputs are interactive,
 * but answers stay local and are never sent: "Submit" only shows the thank-you screen.
 */
export function FormPreview({ title, description, thankYouMessage, collectContact, questions, className }: FormPreviewProps) {
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({})
  const [contact, setContact] = useState<ContactValue>({ name: '', email: '' })
  const [screen, setScreen] = useState<'form' | 'thanks'>('form')

  function handlePreviewSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setScreen('thanks')
  }

  return (
    <div className={cn('flex flex-col items-center gap-3', className)}>
      <div role="tablist" aria-label="Preview screen" className="inline-flex rounded-full bg-slate-100 p-1 text-xs font-medium">
        {(['form', 'thanks'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={screen === s}
            onClick={() => setScreen(s)}
            className={cn(
              'rounded-full px-3 py-1 transition-colors',
              screen === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700',
            )}
          >
            {s === 'form' ? 'Form' : 'Thank-you screen'}
          </button>
        ))}
      </div>

      {/* Phone frame */}
      <div
        aria-label="Mobile preview"
        role="region"
        className="relative w-full max-w-[340px] rounded-[2.75rem] border-[10px] border-slate-900 bg-slate-900 shadow-2xl shadow-indigo-500/10"
      >
        <div className="absolute top-2 left-1/2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-slate-900" aria-hidden="true" />
        <div className="h-[620px] overflow-y-auto rounded-[2rem] bg-gradient-to-b from-indigo-50 via-white to-white">
          {screen === 'thanks' ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-green-100 text-green-600">
                <CircleCheck className="size-8" aria-hidden="true" />
              </div>
              <p className="text-lg font-semibold text-slate-900">{thankYouMessage.trim() || 'Thank you for your feedback!'}</p>
            </div>
          ) : (
            <form noValidate onSubmit={handlePreviewSubmit} aria-label="Form preview" className="space-y-6 px-3 pt-10 pb-6">
              <header className="space-y-2 px-1">
                <h2 className="text-2xl font-semibold tracking-tight break-words text-balance text-foreground">
                  {title.trim() || 'Untitled form'}
                </h2>
                {description?.trim() && <p className="text-base break-words text-slate-600">{description}</p>}
              </header>

              <div className="space-y-8 rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
                {questions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                    Add a question to see it here.
                  </p>
                ) : (
                  questions.map((q, index) => (
                    <QuestionField
                      key={q.key}
                      question={toFieldQuestion(q)}
                      index={index}
                      value={answers[q.key]}
                      onChange={(value) => setAnswers((prev) => ({ ...prev, [q.key]: value }))}
                    />
                  ))
                )}

                {collectContact && <ContactFields value={contact} onChange={setContact} />}
              </div>

              <SubmitFeedbackButton type="submit" />
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export default FormPreview
