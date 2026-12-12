/**
 * Pure state helpers for the form builder (no React). Unit-tested in builderState.test.ts.
 */
import axios from 'axios'
import { isChoiceType, QUESTION_TYPE_META } from '@/components/forms/questionTypes'
import type { Form, FormUpdateRequest, Question, QuestionType } from '@/types/api'

export const MAX_QUESTIONS = 20
export const MIN_OPTIONS = 2
export const MAX_OPTIONS = 10
export const LIMITS = {
  title: 120,
  description: 500,
  thankYou: 300,
  label: 200,
  helpText: 500,
  option: 100,
} as const

export interface BuilderQuestion {
  /** Stable client-side key (used for React keys and drag-and-drop ids). */
  key: string
  /** Server id; undefined for questions not saved yet. */
  id?: number
  type: QuestionType
  label: string
  help_text: string
  required: boolean
  options: string[] | null
}

export interface BuilderSettings {
  title: string
  description: string
  thank_you_message: string
  is_active: boolean
  collect_contact: boolean
}

export interface BuilderState {
  settings: BuilderSettings
  questions: BuilderQuestion[]
}

let keyCounter = 0
function newKey(): string {
  keyCounter += 1
  return `new-${keyCounter}`
}

function defaultOptions(): string[] {
  return ['Option 1', 'Option 2']
}

export function createQuestion(type: QuestionType): BuilderQuestion {
  return {
    key: newKey(),
    type,
    label: QUESTION_TYPE_META[type].defaultLabel,
    help_text: '',
    required: false,
    options: isChoiceType(type) ? defaultOptions() : null,
  }
}

export function questionFromApi(q: Question): BuilderQuestion {
  return {
    key: `q-${q.id}`,
    id: q.id,
    type: q.type,
    label: q.label,
    help_text: q.help_text ?? '',
    required: q.required,
    options: q.options ? [...q.options] : null,
  }
}

export function fromForm(form: Form): BuilderState {
  return {
    settings: {
      title: form.title,
      description: form.description ?? '',
      thank_you_message: form.thank_you_message,
      is_active: form.is_active,
      collect_contact: form.collect_contact,
    },
    questions: [...form.questions].sort((a, b) => a.position - b.position).map(questionFromApi),
  }
}

/* ------------------------------------------------------------------ */
/* Question list operations (all return new arrays)                    */
/* ------------------------------------------------------------------ */

export function canAddQuestion(list: BuilderQuestion[]): boolean {
  return list.length < MAX_QUESTIONS
}

/** Append a question of `type` (no-op at the 20-question limit). */
export function addQuestion(list: BuilderQuestion[], type: QuestionType): BuilderQuestion[] {
  if (!canAddQuestion(list)) return list
  return [...list, createQuestion(type)]
}

export function removeQuestion(list: BuilderQuestion[], key: string): BuilderQuestion[] {
  return list.filter((q) => q.key !== key)
}

/** Move the item at `from` to index `to` (indices clamped; out-of-range `from` is a no-op). */
export function moveQuestion(list: BuilderQuestion[], from: number, to: number): BuilderQuestion[] {
  if (from < 0 || from >= list.length) return list
  const target = Math.max(0, Math.min(list.length - 1, to))
  if (target === from) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(target, 0, item)
  return next
}

export function moveQuestionByKey(
  list: BuilderQuestion[],
  activeKey: string,
  overKey: string,
): BuilderQuestion[] {
  const from = list.findIndex((q) => q.key === activeKey)
  const to = list.findIndex((q) => q.key === overKey)
  if (from === -1 || to === -1) return list
  return moveQuestion(list, from, to)
}

export function updateQuestion(
  list: BuilderQuestion[],
  key: string,
  patch: Partial<Omit<BuilderQuestion, 'key' | 'id'>>,
): BuilderQuestion[] {
  return list.map((q) => (q.key === key ? { ...q, ...patch } : q))
}

/** Change a question's type, adding default options for choice types and dropping them otherwise. */
export function changeQuestionType(q: BuilderQuestion, type: QuestionType): BuilderQuestion {
  if (q.type === type) return q
  const options = isChoiceType(type) ? (q.options && q.options.length >= MIN_OPTIONS ? q.options : defaultOptions()) : null
  return { ...q, type, options }
}

/* ------------------------------------------------------------------ */
/* Option operations                                                   */
/* ------------------------------------------------------------------ */

export function addOption(options: string[]): string[] {
  if (options.length >= MAX_OPTIONS) return options
  return [...options, `Option ${options.length + 1}`]
}

export function removeOption(options: string[], index: number): string[] {
  if (options.length <= MIN_OPTIONS) return options
  return options.filter((_, i) => i !== index)
}

export function updateOption(options: string[], index: number, value: string): string[] {
  return options.map((o, i) => (i === index ? value : o))
}

/* ------------------------------------------------------------------ */
/* Serialization, validation, dirty state                              */
/* ------------------------------------------------------------------ */

export function toUpdateRequest(state: BuilderState): FormUpdateRequest {
  const { settings } = state
  return {
    title: settings.title.trim(),
    description: settings.description.trim() || null,
    thank_you_message: settings.thank_you_message.trim(),
    is_active: settings.is_active,
    collect_contact: settings.collect_contact,
    questions: state.questions.map((q, position) => ({
      ...(q.id !== undefined ? { id: q.id } : {}),
      position,
      type: q.type,
      label: q.label.trim(),
      help_text: q.help_text.trim() || null,
      required: q.required,
      options: isChoiceType(q.type) ? (q.options ?? []).map((o) => o.trim()) : null,
    })),
  }
}

/** True when the two states would produce a different save payload. */
export function isDirty(current: BuilderState, saved: BuilderState): boolean {
  return JSON.stringify(toUpdateRequest(current)) !== JSON.stringify(toUpdateRequest(saved))
}

export interface BuilderErrors {
  /** Form-level errors keyed by settings field. */
  settings: Partial<Record<keyof BuilderSettings | 'questions', string>>
  /** Question errors keyed by question key. */
  questions: Record<string, string>
}

export function hasErrors(errors: BuilderErrors): boolean {
  return Object.keys(errors.settings).length > 0 || Object.keys(errors.questions).length > 0
}

/** Client-side mirror of the API limits, so most problems are caught before saving. */
export function validateBuilder(state: BuilderState): BuilderErrors {
  const errors: BuilderErrors = { settings: {}, questions: {} }
  const { settings, questions } = state
  const title = settings.title.trim()
  if (!title) errors.settings.title = 'Title is required'
  else if (title.length > LIMITS.title) errors.settings.title = `Title must be at most ${LIMITS.title} characters`
  if (settings.description.trim().length > LIMITS.description)
    errors.settings.description = `Description must be at most ${LIMITS.description} characters`
  const thanks = settings.thank_you_message.trim()
  if (!thanks) errors.settings.thank_you_message = 'Thank-you message is required'
  else if (thanks.length > LIMITS.thankYou)
    errors.settings.thank_you_message = `Thank-you message must be at most ${LIMITS.thankYou} characters`

  if (questions.length === 0) errors.settings.questions = 'Add at least one question'
  else if (questions.length > MAX_QUESTIONS) errors.settings.questions = `At most ${MAX_QUESTIONS} questions`

  for (const q of questions) {
    const label = q.label.trim()
    let message: string | undefined
    if (!label) message = 'Question text is required'
    else if (label.length > LIMITS.label) message = `Question text must be at most ${LIMITS.label} characters`
    else if (q.help_text.trim().length > LIMITS.helpText)
      message = `Help text must be at most ${LIMITS.helpText} characters`
    else if (isChoiceType(q.type)) {
      const options = (q.options ?? []).map((o) => o.trim())
      if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS)
        message = `Add between ${MIN_OPTIONS} and ${MAX_OPTIONS} options`
      else if (options.some((o) => !o)) message = 'Options cannot be empty'
      else if (options.some((o) => o.length > LIMITS.option))
        message = `Options must be at most ${LIMITS.option} characters`
      else if (new Set(options.map((o) => o.toLowerCase())).size !== options.length)
        message = 'Options must be unique'
    }
    if (message) errors.questions[q.key] = message
  }
  return errors
}

/**
 * Map a 422 response from PUT /forms/:id onto builder fields.
 * FastAPI `loc` looks like ["body", "questions", 2, "label"] or ["body", "title"].
 */
export function serverErrorsFromResponse(err: unknown, state: BuilderState): BuilderErrors | null {
  if (!axios.isAxiosError(err) || err.response?.status !== 422) return null
  const detail: unknown = (err.response.data as { detail?: unknown } | undefined)?.detail
  if (!Array.isArray(detail)) return null
  const errors: BuilderErrors = { settings: {}, questions: {} }
  for (const item of detail as { loc?: unknown[]; msg?: string }[]) {
    const loc = (item.loc ?? []).filter((p) => p !== 'body')
    const msg = (item.msg ?? 'Invalid value').replace(/^Value error, /, '')
    const [field, index] = loc
    if (field === 'questions' && typeof index === 'number' && state.questions[index]) {
      errors.questions[state.questions[index].key] ??= msg
    } else if (typeof field === 'string' && field in state.settings) {
      errors.settings[field as keyof BuilderSettings] ??= msg
    } else if (field === 'questions') {
      errors.settings.questions ??= msg
    }
  }
  return hasErrors(errors) ? errors : null
}
