import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SharePage from '@/pages/share/SharePage'
import { shareService } from '@/services/shareService'
import type { Form, ShareInfo } from '@/types/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock('@/services/shareService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/shareService')>()
  return {
    ...actual,
    saveBlob: vi.fn(),
    shareService: {
      getShareInfo: vi.fn(),
      getForm: vi.fn(),
      fetchQrBlob: vi.fn(),
      copyToClipboard: vi.fn(),
    },
  }
})

const { toast } = await import('sonner')
const { saveBlob } = await import('@/services/shareService')

const SHARE: ShareInfo = {
  public_url: 'http://localhost:5173/f/abc123',
  qr_png_url: 'http://localhost:8000/api/v1/forms/7/qr?format=png',
  qr_svg_url: 'http://localhost:8000/api/v1/forms/7/qr?format=svg',
}

const FORM: Form = {
  id: 7,
  public_id: 'abc123',
  title: 'Cafe feedback',
  description: null,
  thank_you_message: 'Thanks!',
  is_active: true,
  collect_contact: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  questions: [],
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/forms/7/share']}>
        <Routes>
          <Route path="/forms/:id/share" element={<SharePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('SharePage', () => {
  beforeEach(() => {
    vi.mocked(shareService.getShareInfo).mockResolvedValue(SHARE)
    vi.mocked(shareService.getForm).mockResolvedValue(FORM)
    vi.mocked(shareService.fetchQrBlob).mockResolvedValue(new Blob(['png'], { type: 'image/png' }))
    vi.mocked(shareService.copyToClipboard).mockResolvedValue(undefined)
    URL.createObjectURL = vi.fn(() => 'blob:qr')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('renders the public link, title and open-form link', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Cafe feedback', level: 1 })).toBeInTheDocument()
    expect(screen.getByLabelText('Public form link')).toHaveValue(SHARE.public_url)
    expect(screen.getByRole('link', { name: /open form/i })).toHaveAttribute('href', SHARE.public_url)
    expect(shareService.getShareInfo).toHaveBeenCalledWith('7')
  })

  it('copies the link and shows a toast', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: /copy link/i }))
    await waitFor(() => expect(shareService.copyToClipboard).toHaveBeenCalledWith(SHARE.public_url))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Link copied to clipboard'))
    expect(await screen.findByRole('button', { name: /copied/i })).toBeInTheDocument()
  })

  it('previews the QR code from the fetched blob', async () => {
    renderPage()
    const img = await screen.findByAltText('QR code linking to the public feedback form')
    expect(shareService.fetchQrBlob).toHaveBeenCalledWith(SHARE.qr_png_url)
    await waitFor(() => expect(img).toHaveAttribute('src', 'blob:qr'))
  })

  it('downloads PNG and SVG through the blob service', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Download PNG' }))
    await waitFor(() =>
      expect(shareService.fetchQrBlob).toHaveBeenCalledWith(
        'http://localhost:8000/api/v1/forms/7/qr?format=png&scale=20',
      ),
    )
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'feedbackhub-abc123.png'))

    await user.click(screen.getByRole('button', { name: 'Download SVG' }))
    await waitFor(() =>
      expect(shareService.fetchQrBlob).toHaveBeenCalledWith(
        'http://localhost:8000/api/v1/forms/7/qr?format=svg&scale=20',
      ),
    )
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'feedbackhub-abc123.svg'))
  })

  it('prints the QR card', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const user = userEvent.setup()
    renderPage()
    const button = await screen.findByRole('button', { name: /print qr card/i })
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    expect(print).toHaveBeenCalledOnce()
    const card = screen.getByTestId('printable-qr-card')
    expect(card).toHaveTextContent('Scan to share your feedback')
    expect(card).toHaveTextContent('localhost:5173/f/abc123')
    print.mockRestore()
  })

  it('shows a not-found state for 404s', async () => {
    vi.mocked(shareService.getShareInfo).mockRejectedValue(
      Object.assign(new Error('nope'), { isAxiosError: true, response: { status: 404, data: {} } }),
    )
    renderPage()
    expect(await screen.findByText('Form not found')).toBeInTheDocument()
  })
})
