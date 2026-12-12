import { ChoiceAnswer } from '@/components/public/ChoiceAnswer'
import { NpsScale } from '@/components/public/NpsScale'
import { StarRating } from '@/components/public/StarRating'
import { TextAnswer } from '@/components/public/TextAnswer'
import { isTextType, TEXT_MAX_LENGTH, type AnswerValue } from '@/components/public/answers'
import type { Question } from '@/types/api'

/**
 * The fields QuestionField renders. A saved `Question` fits, and so do the form builder's draft
 * questions (FormPreview passes the draft's string key as `id`, since unsaved questions have none).
 */
export type FieldQuestion = Pick<Question, 'type' | 'label' | 'help_text' | 'required' | 'options'> & {
  id: number | string
}

export interface QuestionFieldProps {
  question: FieldQuestion
  index: number
  value: AnswerValue
  onChange: (value: AnswerValue) => void
  error?: string
}

/** One question: numbered label, optional help text, the right input, and its error. */
export function QuestionField({ question, index, value, onChange, error }: QuestionFieldProps) {
  const base = `q-${question.id}`
  const labelId = `${base}-label`
  const helpId = question.help_text ? `${base}-help` : undefined
  const errorId = error ? `${base}-error` : undefined
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined
  const invalid = Boolean(error)

  let control
  if (question.type === 'rating') {
    control = (
      <StarRating
        name={base}
        value={typeof value === 'number' ? value : undefined}
        onChange={onChange}
        labelledBy={labelId}
        describedBy={describedBy}
        invalid={invalid}
      />
    )
  } else if (question.type === 'nps') {
    control = (
      <NpsScale
        name={base}
        value={typeof value === 'number' ? value : undefined}
        onChange={onChange}
        labelledBy={labelId}
        describedBy={describedBy}
        invalid={invalid}
      />
    )
  } else if (isTextType(question.type)) {
    control = (
      <TextAnswer
        id={`${base}-input`}
        multiline={question.type === 'long_text'}
        value={typeof value === 'string' ? value : ''}
        onChange={onChange}
        maxLength={TEXT_MAX_LENGTH[question.type]}
        required={question.required}
        describedBy={describedBy}
        invalid={invalid}
      />
    )
  } else {
    control = (
      <ChoiceAnswer
        name={base}
        options={question.options ?? []}
        multiple={question.type === 'multi_choice'}
        value={Array.isArray(value) ? value : []}
        onChange={onChange}
        labelledBy={labelId}
        describedBy={describedBy}
        invalid={invalid}
      />
    )
  }

  const labelClass = 'block text-base font-semibold leading-snug text-foreground'
  const labelContent = (
    <>
      <span className="mr-1.5 text-indigo-600" aria-hidden="true">
        {index + 1}.
      </span>
      {question.label}
      {question.required && (
        <>
          <span className="ml-1 text-red-600" aria-hidden="true">
            *
          </span>
          <span className="sr-only"> (required)</span>
        </>
      )}
    </>
  )

  return (
    <section className="space-y-3" aria-labelledby={labelId}>
      <div className="space-y-1">
        {isTextType(question.type) ? (
          <label id={labelId} htmlFor={`${base}-input`} className={labelClass}>
            {labelContent}
          </label>
        ) : (
          <p id={labelId} className={labelClass}>
            {labelContent}
          </p>
        )}
        {question.help_text && (
          <p id={helpId} className="text-sm text-muted-foreground">
            {question.help_text}
          </p>
        )}
      </div>
      {control}
      {error && (
        <p id={errorId} className="text-sm font-medium text-red-600">
          {error}
        </p>
      )}
    </section>
  )
}

export default QuestionField
