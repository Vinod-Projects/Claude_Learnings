import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FormBuilderPage from '@/pages/forms/FormBuilderPage'
import FormsListPage from '@/pages/forms/FormsListPage'
import NewFormPage from '@/pages/forms/NewFormPage'
import { formsService } from '@/services/formsService'
import type { Form, FormSummary } from '@/types/api'

vi.mock('@/services/formsService', () => ({
  formsService: {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    duplicate: vi.fn(),
  },
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const service = vi.mocked(formsService)

const form: Form = {
  id: 5,
  public_id: 'pub1234567',
  title: 'Cafe feedback',
  description: null,
  thank_you_message: 'Thank you for your feedback!',
  is_active: true,
  collect_contact: false,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  questions: [
    { id: 11, position: 0, type: 'rating', label: 'Overall rating', help_text: null, required: true, options: null },
  ],
}

const summary: FormSummary = {
  id: 5,
  public_id: 'pub1234567',
  title: 'Cafe feedback',
  is_active: false,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  question_count: 4,
  response_count: 1,
  last_response_at: null,
}

/**
 * Renders in a data router (the builder's unsaved-changes guard needs useBlocker).
 * Pass several paths to start with history; the last one is the current entry.
 */
function renderRoutes(path: string | string[], routes: Record<string, ReactElement>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const entries = Array.isArray(path) ? path : [path]
  const router = createMemoryRouter(
    Object.entries(routes).map(([p, element]) => ({ path: p, element })),
    { initialEntries: entries, initialIndex: entries.length - 1 },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormsListPage', () => {
  it('shows the empty state with a create call to action', async () => {
    service.list.mockResolvedValue([])
    const user = userEvent.setup()
    renderRoutes('/forms', { '/forms': <FormsListPage />, '/forms/new': <p>new form page</p> })
    const cta = await screen.findByRole('button', { name: /Create your first form/ })
    expect(screen.getByText('No forms yet')).toBeInTheDocument()
    await user.click(cta)
    expect(await screen.findByText('new form page')).toBeInTheDocument()
  })

  it('lists forms with status and counts', async () => {
    service.list.mockResolvedValue([summary])
    renderRoutes('/forms', { '/forms': <FormsListPage /> })
    expect(await screen.findByRole('link', { name: 'Cafe feedback' })).toHaveAttribute('href', '/forms/5/edit')
    expect(screen.getByText('Paused')).toBeInTheDocument()
    expect(screen.getByText('4 questions')).toBeInTheDocument()
    expect(screen.getByText('1 response')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Share/ })).toHaveAttribute('href', '/forms/5/share')
  })
})

describe('NewFormPage', () => {
  it('creates a form from the chosen template and opens the builder', async () => {
    service.create.mockResolvedValue(form)
    const user = userEvent.setup()
    renderRoutes('/forms/new', { '/forms/new': <NewFormPage />, '/forms/:id/edit': <p>builder</p> })
    await user.click(screen.getByRole('radio', { name: 'Restaurant' }))
    const title = screen.getByLabelText(/Name your form/)
    expect(title).toHaveValue('How was your meal?')
    await user.clear(title)
    await user.type(title, 'Lunch survey')
    await user.click(screen.getByRole('button', { name: /Create form/ }))
    expect(await screen.findByText('builder')).toBeInTheDocument()
    expect(service.create).toHaveBeenCalledWith({ title: 'Lunch survey', template: 'restaurant' })
  })
})

describe('FormBuilderPage', () => {
  it('adds a question, shows it in the preview and saves the full payload', async () => {
    service.get.mockResolvedValue(form)
    service.update.mockImplementation(async (_id, payload) => ({
      ...form,
      title: payload.title,
      questions: payload.questions.map((q, i) => ({
        id: q.id ?? 100 + i,
        position: q.position,
        type: q.type,
        label: q.label,
        help_text: q.help_text,
        required: q.required,
        options: q.options,
      })),
    }))
    const user = userEvent.setup()
    renderRoutes('/forms/5/edit', { '/forms/:id/edit': <FormBuilderPage /> })

    const save = await screen.findByRole('button', { name: /Saved/ })
    expect(save).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Add question' }))
    await user.click(await screen.findByRole('menuitem', { name: /Long text/ }))

    const preview = screen.getByRole('region', { name: 'Mobile preview' })
    expect(within(preview).getByText('Tell us more')).toBeInTheDocument()
    expect(within(preview).getAllByRole('radio', { name: /star/ })).toHaveLength(5)

    // The new question's editor is open; rename it.
    const label = screen.getByLabelText('Question')
    await user.clear(label)
    await user.type(label, 'Anything else?')
    expect(within(preview).getByText('Anything else?')).toBeInTheDocument()

    const saveChanges = screen.getByRole('button', { name: /Save changes/ })
    await user.click(saveChanges)

    await waitFor(() => expect(service.update).toHaveBeenCalledTimes(1))
    expect(service.update).toHaveBeenCalledWith(5, {
      title: 'Cafe feedback',
      description: null,
      thank_you_message: 'Thank you for your feedback!',
      is_active: true,
      collect_contact: false,
      questions: [
        { id: 11, position: 0, type: 'rating', label: 'Overall rating', help_text: null, required: true, options: null },
        { position: 1, type: 'long_text', label: 'Anything else?', help_text: null, required: false, options: null },
      ],
    })
    expect(await screen.findByRole('button', { name: /Saved/ })).toBeDisabled()
  })

  it('previews with the public form inputs: interactive, but never submits', async () => {
    service.get.mockResolvedValue({
      ...form,
      collect_contact: true,
      questions: [
        ...form.questions,
        { id: 12, position: 1, type: 'nps', label: 'Recommend us?', help_text: null, required: false, options: null },
        { id: 13, position: 2, type: 'short_text', label: 'Your name for the barista', help_text: 'Optional', required: false, options: null },
      ],
    })
    const user = userEvent.setup()
    renderRoutes('/forms/5/edit', { '/forms/:id/edit': <FormBuilderPage /> })
    await screen.findByRole('button', { name: /Saved/ })
    const preview = screen.getByRole('region', { name: 'Mobile preview' })

    // Same star labels and NPS scale as the public form.
    const star = within(preview).getByRole('radio', { name: '4 stars, Good' })
    await user.click(star)
    expect(star).toBeChecked()
    expect(within(preview).getByText('Good')).toBeInTheDocument()
    await user.click(within(preview).getByRole('radio', { name: '9' }))
    expect(within(preview).getByRole('radio', { name: '9' })).toBeChecked()
    expect(within(preview).getByText('0 = Not likely')).toBeInTheDocument()

    // Text input is labelled, described by help text and limited to the API max.
    const text = within(preview).getByRole('textbox', { name: /Your name for the barista/ })
    expect(text).toHaveAttribute('maxlength', '200')
    expect(text).toHaveAccessibleDescription(/Optional/)
    await user.type(text, 'Sam')
    expect(text).toHaveValue('Sam')
    expect(within(preview).getByText('3/200')).toBeInTheDocument()
    expect(within(preview).getByLabelText('Email')).toBeInTheDocument()

    // Preview answers never mark the form dirty or reach the API.
    expect(screen.getByRole('button', { name: /Saved/ })).toBeDisabled()
    await user.click(within(preview).getByRole('button', { name: 'Submit feedback' }))
    expect(within(preview).getByText('Thank you for your feedback!')).toBeInTheDocument()
    expect(service.update).not.toHaveBeenCalled()
  })

  it('asks before leaving with unsaved changes, including browser back', async () => {
    service.get.mockResolvedValue(form)
    const user = userEvent.setup()
    const router = renderRoutes(['/forms', '/forms/5/edit'], {
      '/forms': <p>forms list</p>,
      '/forms/:id/edit': <FormBuilderPage />,
    })
    await screen.findByRole('button', { name: /Saved/ })

    // Make an edit.
    await user.type(screen.getByLabelText('Title'), '!')
    expect(screen.getByRole('button', { name: /Save changes/ })).toBeEnabled()

    // In-app link: blocked, "Stay" keeps the edits.
    await user.click(screen.getByRole('link', { name: /All forms/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' })
    await user.click(within(dialog).getByRole('button', { name: 'Stay on page' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe('/forms/5/edit')
    expect(screen.getByLabelText('Title')).toHaveValue('Cafe feedback!')

    // Browser back (history POP): blocked too; "Leave" proceeds.
    await act(() => router.navigate(-1))
    const again = await screen.findByRole('dialog', { name: 'Leave without saving?' })
    expect(router.state.location.pathname).toBe('/forms/5/edit')
    await user.click(within(again).getByRole('button', { name: 'Leave without saving' }))
    expect(await screen.findByText('forms list')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/forms')
  })

  it('does not block navigation when there are no unsaved changes', async () => {
    service.get.mockResolvedValue(form)
    const user = userEvent.setup()
    renderRoutes('/forms/5/edit', { '/forms': <p>forms list</p>, '/forms/:id/edit': <FormBuilderPage /> })
    await screen.findByRole('button', { name: /Saved/ })
    await user.click(screen.getByRole('link', { name: /All forms/ }))
    expect(await screen.findByText('forms list')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('blocks saving when a question label is empty', async () => {
    service.get.mockResolvedValue(form)
    const user = userEvent.setup()
    renderRoutes('/forms/5/edit', { '/forms/:id/edit': <FormBuilderPage /> })
    await user.click(await screen.findByRole('button', { name: /Overall rating/ }))
    await user.clear(screen.getByLabelText('Question'))
    await user.click(screen.getByRole('button', { name: /Save changes/ }))
    expect(await screen.findByText('Question text is required')).toBeInTheDocument()
    expect(service.update).not.toHaveBeenCalled()
  })
})
