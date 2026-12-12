import { cn } from '@/lib/utils'

export interface NpsScaleProps {
  name: string
  value: number | undefined
  onChange: (value: number) => void
  labelledBy?: string
  describedBy?: string
  invalid?: boolean
}

const SCORES = Array.from({ length: 11 }, (_, i) => i)

function selectedColor(score: number): string {
  if (score <= 6) return 'border-red-500 bg-red-500 text-white'
  if (score <= 8) return 'border-amber-500 bg-amber-500 text-white'
  return 'border-green-600 bg-green-600 text-white'
}

/** 0-10 "how likely are you to recommend" scale; native radios, wraps to two rows in narrow containers. */
export function NpsScale({ name, value, onChange, labelledBy, describedBy, invalid }: NpsScaleProps) {
  const hintId = `${name}-hint`
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={[hintId, describedBy].filter(Boolean).join(' ')}
      aria-invalid={invalid || undefined}
      className="@container space-y-2"
    >
      {/* Container query (not a viewport breakpoint) so the builder's phone-frame preview wraps like a phone. */}
      <div className="grid grid-cols-6 gap-2 @sm:grid-cols-11">
        {SCORES.map((score) => {
          const id = `${name}-${score}`
          const checked = value === score
          return (
            <label key={score} htmlFor={id} className="relative block cursor-pointer">
              <input
                id={id}
                type="radio"
                name={name}
                value={score}
                checked={checked}
                onChange={() => onChange(score)}
                className="peer sr-only"
              />
              <span
                className={cn(
                  'flex h-12 items-center justify-center rounded-xl border text-base font-semibold tabular-nums transition-colors',
                  'peer-focus-visible:ring-3 peer-focus-visible:ring-indigo-400/60',
                  checked
                    ? selectedColor(score)
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50',
                )}
              >
                {score}
              </span>
            </label>
          )
        })}
      </div>
      <div id={hintId} className="flex justify-between text-xs text-muted-foreground">
        <span>0 = Not likely</span>
        <span>10 = Very likely</span>
      </div>
    </div>
  )
}

export default NpsScale
