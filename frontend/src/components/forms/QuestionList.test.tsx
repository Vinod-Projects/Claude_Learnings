import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { createQuestion, type BuilderQuestion } from '@/components/forms/builderState'
import { QuestionList } from '@/components/forms/QuestionList'

function makeQuestions(): BuilderQuestion[] {
  return [
    { ...createQuestion('rating'), label: 'First' },
    { ...createQuestion('short_text'), label: 'Second' },
    { ...createQuestion('single_choice'), label: 'Third' },
  ]
}

function Harness({ initial = makeQuestions() }: { initial?: BuilderQuestion[] }) {
  const [questions, setQuestions] = useState(initial)
  const [expanded, setExpanded] = useState<string | null>(null)
  return (
    <QuestionList
      questions={questions}
      onChange={setQuestions}
      expandedKey={expanded}
      onExpandedChange={setExpanded}
    />
  )
}

const itemLabels = () =>
  screen.getAllByTestId('question-item').map((li) => within(li).getAllByText(/First|Second|Third|Renamed/)[0].textContent)

describe('QuestionList', () => {
  it('renders questions in order with drag handles', () => {
    render(<Harness />)
    expect(itemLabels()).toEqual(['First', 'Second', 'Third'])
    expect(screen.getByRole('button', { name: 'Drag to reorder question 1' })).toBeInTheDocument()
  })

  it('reorders with the move buttons', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.getByRole('button', { name: 'Move question 1 up' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Move question 1 down' }))
    expect(itemLabels()).toEqual(['Second', 'First', 'Third'])
    await user.click(screen.getByRole('button', { name: 'Move question 3 up' }))
    expect(itemLabels()).toEqual(['Second', 'Third', 'First'])
  })

  it('removes a question but never the last one', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Delete question 2' }))
    expect(itemLabels()).toEqual(['First', 'Third'])
    await user.click(screen.getByRole('button', { name: 'Delete question 1' }))
    expect(itemLabels()).toEqual(['Third'])
    expect(screen.getByRole('button', { name: 'Delete question 1' })).toBeDisabled()
  })

  it('opens the editor and edits the label and options', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: /Third/ }))
    const label = screen.getByLabelText('Question')
    await user.clear(label)
    await user.type(label, 'Renamed')
    expect(itemLabels()).toEqual(['First', 'Second', 'Renamed'])

    expect(screen.getAllByRole('textbox', { name: /^Option \d$/ })).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Remove option 1' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Add option' }))
    expect(screen.getAllByRole('textbox', { name: /^Option \d$/ })).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Remove option 3' }))
    expect(screen.getAllByRole('textbox', { name: /^Option \d$/ })).toHaveLength(2)
  })
})
