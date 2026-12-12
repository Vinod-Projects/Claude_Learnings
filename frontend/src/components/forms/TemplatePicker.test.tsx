import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TemplatePicker } from '@/components/forms/TemplatePicker'

describe('TemplatePicker', () => {
  it('shows the five templates with a question preview', () => {
    render(<TemplatePicker value="blank" onChange={() => {}} />)
    const cards = screen.getAllByRole('radio')
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual([
      'Blank',
      'Restaurant',
      'Retail',
      'Service',
      'Event',
    ])
    expect(screen.getByRole('radio', { name: 'Blank' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getAllByText('+ 2 more')).toHaveLength(4)
    expect(screen.getByText(/How did you dine with us today\?/)).toBeInTheDocument()
  })

  it('calls onChange with the selected template', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<TemplatePicker value="blank" onChange={onChange} />)
    await user.click(screen.getByRole('radio', { name: 'Restaurant' }))
    expect(onChange).toHaveBeenCalledWith('restaurant')
  })
})
