import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ResponseAnswer } from '@/types/api'

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={cn('size-5', n <= value ? 'fill-amber-400 text-amber-400' : 'fill-transparent text-slate-300')}
        />
      ))}
    </span>
  )
}

function npsColor(score: number): string {
  if (score <= 6) return 'bg-red-50 text-red-700 ring-red-600/20'
  if (score <= 8) return 'bg-amber-50 text-amber-800 ring-amber-600/20'
  return 'bg-green-50 text-green-700 ring-green-600/20'
}

function AnswerValue({ answer }: { answer: ResponseAnswer }) {
  const { question_type: type } = answer
  if (type === 'rating' && answer.value_number != null) return <Stars value={answer.value_number} />
  if (type === 'nps' && answer.value_number != null)
    return (
      <span
        className={cn(
          'inline-flex items-baseline gap-1 rounded-lg px-2.5 py-1 text-sm font-semibold tabular-nums ring-1 ring-inset',
          npsColor(answer.value_number),
        )}
      >
        {answer.value_number}
        <span className="text-xs font-normal opacity-70">/ 10</span>
      </span>
    )
  if (answer.value_choices && answer.value_choices.length > 0)
    return (
      <ul className="flex flex-wrap gap-1.5">
        {answer.value_choices.map((choice) => (
          <li key={choice} className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-700 ring-1 ring-indigo-600/15 ring-inset">
            {choice}
          </li>
        ))}
      </ul>
    )
  if (answer.value_text) return <p className="whitespace-pre-wrap text-foreground">{answer.value_text}</p>
  return <span className="text-muted-foreground italic">No answer</span>
}

/** Answers with their question labels, in question order. */
export function AnswerList({ answers }: { answers: ResponseAnswer[] }) {
  if (answers.length === 0) return <p className="text-sm text-muted-foreground">No answers.</p>
  return (
    <dl className="divide-y divide-border">
      {answers.map((answer) => (
        <div key={answer.question_id} className="space-y-2 py-4 first:pt-0 last:pb-0">
          <dt className="text-sm font-medium text-muted-foreground">{answer.question_label}</dt>
          <dd>
            <AnswerValue answer={answer} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

export default AnswerList
