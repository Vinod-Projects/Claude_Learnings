import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PublicFormPage from '@/pages/public/PublicFormPage'
import ThanksPage from '@/pages/public/ThanksPage'
import { publicService } from '@/services/publicService'
import type { PublicForm } from '@/types/api'

vi.mock('@/services/publicService', () => ({
  publicService: { getForm: vi.fn(), submit: vi.fn() },
}))

const getForm = vi.mocked(publicService.getForm)
const submit = vi.mocked(publicService.submit)

const FORM: PublicForm = {
  public_id: 'abc123',
  title: 'Cafe feedback',
  description: 'Tell us how we did',
  collect_contact: true,
  questions: [
    { id: 1, position: 0, type: 'rating', label: 'Overall', help_text: null, required: true, options: null },
    { id: 2, position: 1, type: 'nps', label: 'Recommend us?', help_text: null, required: false, options: null },
    { id: 3, position: 2, type: 'long_text', label: 'Comments', help_text: 'Anything else?', required: true, options: null },
    {
      id: 4,
      position: 3,
      type: 'single_choice',
      label: 'Visit type',
      help_text: null,
      required: false,
      options: ['Dine in', 'Takeaway'],
    },
    {
      id: 5,
      position: 4,
      type: 'multi_choice',
      label: 'What did you like?',
      help_text: null,
      required: false,
      options: ['Food', 'Staff', 'Price'],
    },
  ],
}

function httpError(status: number): AxiosError {
  return new AxiosError('fail', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { detail: 'x' },
  })
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/f/:publicId" element={<PublicFormPage />} />
          <Route path="/f/:publicId/thanks" element={<ThanksPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => vi.clearAllMocks())

describe('PublicFormPage', () => {
  it('renders the form with every question type and the footer', async () => {
    getForm.mockResolvedValue(FORM)
    renderAt('/f/abc123')
    expect(await screen.findByRole('heading', { name: 'Cafe feedback' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio', { name: /star/ })).toHaveLength(5)
    expect(screen.getByText('0 = Not likely')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Comments/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Takeaway' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Staff' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByText(/Powered by/)).toHaveTextContent('Powered by FeedbackHub')
  })

  it('blocks submission when required questions are unanswered', async () => {
    getForm.mockResolvedValue(FORM)
    const user = userEvent.setup()
    renderAt('/f/abc123')
    await user.click(await screen.findByRole('button', { name: 'Submit feedback' }))
    expect(screen.getByText('Please choose an answer.')).toBeInTheDocument()
    expect(screen.getByText('Please enter an answer.')).toBeInTheDocument()
    expect(submit).not.toHaveBeenCalled()
  })

  it('submits answers with source=qr and shows the thank-you page', async () => {
    getForm.mockResolvedValue(FORM)
    submit.mockResolvedValue({ thank_you_message: 'Cheers, see you soon!' })
    const user = userEvent.setup()
    renderAt('/f/abc123?src=qr')

    await user.click(await screen.findByRole('radio', { name: /4 stars/ }))
    await user.click(within(screen.getByRole('radiogroup', { name: 'Recommend us?' })).getByLabelText('9'))
    await user.type(screen.getByRole('textbox', { name: /Comments/ }), '  Great coffee  ')
    await user.click(screen.getByRole('radio', { name: 'Dine in' }))
    await user.click(screen.getByRole('checkbox', { name: 'Food' }))
    await user.click(screen.getByRole('checkbox', { name: 'Staff' }))
    await user.click(screen.getByRole('checkbox', { name: 'Food' }))
    await user.type(screen.getByLabelText('Name'), 'Ann')
    await user.click(screen.getByRole('button', { name: 'Submit feedback' }))

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    expect(submit).toHaveBeenCalledWith('abc123', {
      answers: [
        { question_id: 1, value_number: 4 },
        { question_id: 2, value_number: 9 },
        { question_id: 3, value_text: 'Great coffee' },
        { question_id: 4, value_choices: ['Dine in'] },
        { question_id: 5, value_choices: ['Staff'] },
      ],
      source: 'qr',
      website: '',
      respondent_name: 'Ann',
      respondent_email: null,
    })
    expect(await screen.findByRole('heading', { name: 'Cheers, see you soon!' })).toBeInTheDocument()
  })

  it('uses source=link without the qr param and validates the email', async () => {
    getForm.mockResolvedValue({ ...FORM, questions: [FORM.questions[1]] })
    submit.mockResolvedValue({ thank_you_message: 'Thanks' })
    const user = userEvent.setup()
    renderAt('/f/abc123')
    await user.click(await screen.findByLabelText('10'))
    await user.type(screen.getByLabelText('Email'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Submit feedback' }))
    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument()
    expect(submit).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Email'))
    await user.click(screen.getByRole('button', { name: 'Submit feedback' }))
    await waitFor(() => expect(submit).toHaveBeenCalled())
    expect(submit.mock.calls[0][1].source).toBe('link')
  })

  it('keeps the honeypot hidden from screen readers and out of the tab order', async () => {
    getForm.mockResolvedValue(FORM)
    renderAt('/f/abc123')
    await screen.findByRole('heading', { name: 'Cafe feedback' })
    // Not exposed in the accessibility tree.
    expect(screen.queryByRole('textbox', { name: 'Website' })).not.toBeInTheDocument()
    const input = document.querySelector<HTMLInputElement>('input[name="website"]')
    expect(input).not.toBeNull()
    expect(input?.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(input).toHaveAttribute('tabindex', '-1')
    expect(input).toHaveAttribute('autocomplete', 'off')
  })

  it('shows "Form not found" for 404', async () => {
    getForm.mockRejectedValue(httpError(404))
    renderAt('/f/missing')
    expect(await screen.findByRole('heading', { name: 'Form not found' })).toBeInTheDocument()
  })

  it('shows the closed message for 410', async () => {
    getForm.mockRejectedValue(httpError(410))
    renderAt('/f/closed')
    expect(
      await screen.findByRole('heading', { name: 'This form is no longer accepting responses' }),
    ).toBeInTheDocument()
  })

  it("shows the backend's rate-limit detail when loading the form returns 429", async () => {
    const error = httpError(429)
    error.response!.data = { detail: 'Too many requests. Please try again later.' }
    error.response!.headers = { 'retry-after': '60' }
    getForm.mockRejectedValue(error)
    renderAt('/f/abc123')
    expect(await screen.findByRole('heading', { name: "Couldn't load this form" })).toBeInTheDocument()
    expect(screen.getByText('Too many requests. Please try again later.')).toBeInTheDocument()
  })

  it('shows a rate-limit message when submission returns 429', async () => {
    getForm.mockResolvedValue({ ...FORM, questions: [FORM.questions[0]] })
    submit.mockRejectedValue(httpError(429))
    const user = userEvent.setup()
    renderAt('/f/abc123')
    await user.click(await screen.findByRole('radio', { name: /5 stars/ }))
    await user.click(screen.getByRole('button', { name: 'Submit feedback' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/wait a minute/)
  })
})

describe('ThanksPage', () => {
  it('falls back to the default message without navigation state', () => {
    renderAt('/f/abc123/thanks')
    expect(screen.getByRole('heading', { name: 'Thank you for your feedback!' })).toBeInTheDocument()
  })
})
