import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'
import {
  addOption,
  addQuestion,
  changeQuestionType,
  createQuestion,
  fromForm,
  hasErrors,
  isDirty,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  moveQuestion,
  moveQuestionByKey,
  removeOption,
  removeQuestion,
  serverErrorsFromResponse,
  toUpdateRequest,
  updateQuestion,
  validateBuilder,
  type BuilderQuestion,
} from '@/components/forms/builderState'
import type { Form } from '@/types/api'

const form: Form = {
  id: 7,
  public_id: 'abc123defg',
  title: 'Cafe',
  description: null,
  thank_you_message: 'Thanks!',
  is_active: true,
  collect_contact: false,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  questions: [
    { id: 2, position: 1, type: 'long_text', label: 'Comments', help_text: null, required: false, options: null },
    { id: 1, position: 0, type: 'rating', label: 'Overall', help_text: 'Be honest', required: true, options: null },
    {
      id: 3,
      position: 2,
      type: 'single_choice',
      label: 'Visit',
      help_text: null,
      required: false,
      options: ['Dine-in', 'Takeaway'],
    },
  ],
}

const labels = (list: BuilderQuestion[]) => list.map((q) => q.label)

describe('fromForm / toUpdateRequest', () => {
  it('orders questions by position and round-trips to an update payload', () => {
    const state = fromForm(form)
    expect(labels(state.questions)).toEqual(['Overall', 'Comments', 'Visit'])
    const payload = toUpdateRequest(state)
    expect(payload.description).toBeNull()
    expect(payload.questions.map((q) => [q.id, q.position])).toEqual([
      [1, 0],
      [2, 1],
      [3, 2],
    ])
    expect(payload.questions[0].help_text).toBe('Be honest')
    expect(payload.questions[1].help_text).toBeNull()
    expect(payload.questions[2].options).toEqual(['Dine-in', 'Takeaway'])
  })

  it('omits id for new questions and trims text', () => {
    const state = fromForm(form)
    const questions = addQuestion(state.questions, 'short_text')
    const last = questions[questions.length - 1]
    const edited = updateQuestion(questions, last.key, { label: '  Name  ', help_text: '   ' })
    const payload = toUpdateRequest({ ...state, questions: edited })
    const newQ = payload.questions[3]
    expect(newQ).not.toHaveProperty('id')
    expect(newQ.label).toBe('Name')
    expect(newQ.help_text).toBeNull()
    expect(newQ.position).toBe(3)
  })
})

describe('question list operations', () => {
  it('adds a question with defaults for its type', () => {
    const list = addQuestion([], 'multi_choice')
    expect(list).toHaveLength(1)
    expect(list[0].type).toBe('multi_choice')
    expect(list[0].options).toHaveLength(2)
    expect(addQuestion([], 'nps')[0].options).toBeNull()
  })

  it('does not add more than the maximum number of questions', () => {
    let list: BuilderQuestion[] = []
    for (let i = 0; i < MAX_QUESTIONS + 3; i++) list = addQuestion(list, 'rating')
    expect(list).toHaveLength(MAX_QUESTIONS)
  })

  it('removes a question by key', () => {
    const { questions } = fromForm(form)
    expect(labels(removeQuestion(questions, questions[1].key))).toEqual(['Overall', 'Visit'])
  })

  it('reorders questions', () => {
    const { questions } = fromForm(form)
    expect(labels(moveQuestion(questions, 0, 2))).toEqual(['Comments', 'Visit', 'Overall'])
    expect(labels(moveQuestion(questions, 2, 0))).toEqual(['Visit', 'Overall', 'Comments'])
    expect(labels(moveQuestion(questions, 1, 99))).toEqual(['Overall', 'Visit', 'Comments'])
    expect(moveQuestion(questions, 5, 0)).toBe(questions)
    expect(labels(moveQuestionByKey(questions, questions[2].key, questions[0].key))).toEqual([
      'Visit',
      'Overall',
      'Comments',
    ])
  })

  it('adds default options when switching to a choice type and drops them otherwise', () => {
    const text = createQuestion('short_text')
    const choice = changeQuestionType(text, 'single_choice')
    expect(choice.options).toEqual(['Option 1', 'Option 2'])
    const multi = changeQuestionType({ ...choice, options: ['A', 'B', 'C'] }, 'multi_choice')
    expect(multi.options).toEqual(['A', 'B', 'C'])
    expect(changeQuestionType(multi, 'rating').options).toBeNull()
  })

  it('keeps options between 2 and 10', () => {
    expect(removeOption(['a', 'b'], 0)).toEqual(['a', 'b'])
    expect(removeOption(['a', 'b', 'c'], 1)).toEqual(['a', 'c'])
    let options = ['a', 'b']
    for (let i = 0; i < 20; i++) options = addOption(options)
    expect(options).toHaveLength(MAX_OPTIONS)
  })
})

describe('validation and dirty state', () => {
  it('accepts a valid form', () => {
    expect(hasErrors(validateBuilder(fromForm(form)))).toBe(false)
  })

  it('flags empty title, empty labels and bad options', () => {
    const state = fromForm(form)
    const [a, , c] = state.questions
    const questions = updateQuestion(
      updateQuestion(state.questions, a.key, { label: '  ' }),
      c.key,
      { options: ['Same', 'same'] },
    )
    const errors = validateBuilder({ settings: { ...state.settings, title: ' ' }, questions })
    expect(errors.settings.title).toBeDefined()
    expect(errors.questions[a.key]).toMatch(/required/)
    expect(errors.questions[c.key]).toMatch(/unique/)
    expect(validateBuilder({ ...state, questions: [] }).settings.questions).toBeDefined()
  })

  it('detects changes', () => {
    const saved = fromForm(form)
    expect(isDirty(fromForm(form), saved)).toBe(false)
    expect(isDirty({ ...saved, settings: { ...saved.settings, is_active: false } }, saved)).toBe(true)
    expect(isDirty({ ...saved, questions: moveQuestion(saved.questions, 0, 1) }, saved)).toBe(true)
  })

  it('maps 422 errors onto questions and settings', () => {
    const state = fromForm(form)
    const err = new AxiosError('Unprocessable', '422', undefined, undefined, {
      status: 422,
      statusText: 'Unprocessable',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: {
        detail: [
          { loc: ['body', 'questions', 2, 'options'], msg: 'Value error, Options must be unique', type: 'value_error' },
          { loc: ['body', 'title'], msg: 'String should have at least 1 character', type: 'string_too_short' },
        ],
      },
    })
    const mapped = serverErrorsFromResponse(err, state)
    expect(mapped?.questions[state.questions[2].key]).toBe('Options must be unique')
    expect(mapped?.settings.title).toMatch(/at least 1/)
    expect(serverErrorsFromResponse(new Error('x'), state)).toBeNull()
  })
})
