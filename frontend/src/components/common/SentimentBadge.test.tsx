import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SentimentBadge } from '@/components/common/SentimentBadge'

describe('SentimentBadge', () => {
  it('renders the label for a completed analysis', () => {
    render(<SentimentBadge label="positive" status="completed" />)
    expect(screen.getByText('Positive')).toBeInTheDocument()
  })

  it('shows an analyzing indicator while pending', () => {
    render(<SentimentBadge label={null} status="pending" />)
    expect(screen.getByRole('status')).toHaveTextContent('Analyzing')
  })

  it('renders a muted state for failed and skipped analyses', () => {
    const { rerender } = render(<SentimentBadge label={null} status="failed" />)
    expect(screen.getByText('Analysis failed')).toBeInTheDocument()
    rerender(<SentimentBadge label={null} status="skipped" />)
    expect(screen.getByText('Not analyzed')).toBeInTheDocument()
  })
})
