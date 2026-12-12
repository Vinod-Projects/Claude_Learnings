import { cn } from '@/lib/utils'

export interface TextAnswerProps {
  id: string
  multiline: boolean
  value: string
  onChange: (value: string) => void
  maxLength: number
  required?: boolean
  describedBy?: string
  invalid?: boolean
}

const FIELD =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-foreground shadow-xs outline-none transition-colors placeholder:text-slate-400 focus-visible:border-indigo-400 focus-visible:ring-3 focus-visible:ring-indigo-400/30 aria-invalid:border-red-400'

/** Short (input) or long (textarea) text answer with a live character counter. */
export function TextAnswer({
  id,
  multiline,
  value,
  onChange,
  maxLength,
  required,
  describedBy,
  invalid,
}: TextAnswerProps) {
  const counterId = `${id}-count`
  const describedByIds = [describedBy, counterId].filter(Boolean).join(' ')
  const nearLimit = value.length > maxLength * 0.9
  const common = {
    id,
    value,
    maxLength,
    required,
    'aria-required': required || undefined,
    'aria-invalid': invalid || undefined,
    'aria-describedby': describedByIds,
  }

  return (
    <div className="space-y-1">
      {multiline ? (
        <textarea
          {...common}
          rows={5}
          placeholder="Type your answer…"
          onChange={(e) => onChange(e.target.value)}
          className={cn(FIELD, 'min-h-32 resize-y')}
        />
      ) : (
        <input
          {...common}
          type="text"
          placeholder="Type your answer…"
          onChange={(e) => onChange(e.target.value)}
          className={cn(FIELD, 'h-12')}
        />
      )}
      <p
        id={counterId}
        className={cn('text-right text-xs tabular-nums', nearLimit ? 'text-amber-700' : 'text-muted-foreground')}
      >
        {value.length}/{maxLength}
      </p>
    </div>
  )
}

export default TextAnswer
