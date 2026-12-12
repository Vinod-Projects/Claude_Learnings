import type { AnswerInput, Question, QuestionType } from '@/types/api'

/** In-progress answer value per question type: number (rating/NPS), string (text), string[] (choice). */
export type AnswerValue = number | string | string[] | undefined
export type AnswerState = Record<number, AnswerValue>

/** Server-side limits (contract section 3). */
export const TEXT_MAX_LENGTH: Record<'short_text' | 'long_text', number> = {
  short_text: 200,
  long_text: 2000,
}

export function isTextType(type: QuestionType): type is 'short_text' | 'long_text' {
  return type === 'short_text' || type === 'long_text'
}

export function isAnswered(value: AnswerValue): boolean {
  if (value === undefined) return false
  if (typeof value === 'number') return true
  if (typeof value === 'string') return value.trim().length > 0
  return value.length > 0
}

/** Required-question errors keyed by question id. */
export function validateAnswers(questions: Question[], answers: AnswerState): Record<number, string> {
  const errors: Record<number, string> = {}
  for (const q of questions) {
    if (q.required && !isAnswered(answers[q.id])) {
      errors[q.id] = isTextType(q.type)
        ? 'Please enter an answer.'
        : q.type === 'multi_choice'
          ? 'Please choose at least one option.'
          : 'Please choose an answer.'
    }
  }
  return errors
}

/** Convert the answer state to the API payload, skipping unanswered questions. */
export function buildAnswerPayload(questions: Question[], answers: AnswerState): AnswerInput[] {
  const payload: AnswerInput[] = []
  for (const q of questions) {
    const value = answers[q.id]
    if (!isAnswered(value)) continue
    if (typeof value === 'number') payload.push({ question_id: q.id, value_number: value })
    else if (typeof value === 'string') payload.push({ question_id: q.id, value_text: value.trim() })
    else if (Array.isArray(value)) payload.push({ question_id: q.id, value_choices: value })
  }
  return payload
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim())
}
