import { Star } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'

export interface StarRatingProps {
  /** Unique name for the radio group (e.g. "q-12"). */
  name: string
  value: number | undefined
  onChange: (value: number) => void
  /** id of the element labelling the group (the question legend). */
  labelledBy?: string
  describedBy?: string
  invalid?: boolean
}

const STAR_LABELS = ['Very poor', 'Poor', 'Okay', 'Good', 'Excellent'] as const

/**
 * 1-5 star rating built on native radio inputs, so arrow keys, Tab and screen
 * readers work out of the box. Each star is a 48px tap target.
 */
export function StarRating({ name, value, onChange, labelledBy, describedBy, invalid }: StarRatingProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const shown = hovered ?? value ?? 0

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      className="flex flex-col items-start gap-1"
    >
      <div className="flex gap-1" onMouseLeave={() => setHovered(null)}>
        {STAR_LABELS.map((text, index) => {
          const star = index + 1
          const id = `${name}-${star}`
          return (
            <label
              key={star}
              htmlFor={id}
              onMouseEnter={() => setHovered(star)}
              className="relative flex size-12 cursor-pointer items-center justify-center rounded-xl transition-transform active:scale-90"
            >
              <input
                id={id}
                type="radio"
                name={name}
                value={star}
                checked={value === star}
                onChange={() => onChange(star)}
                className="peer sr-only"
                aria-label={`${star} star${star > 1 ? 's' : ''}, ${text}`}
              />
              <span className="pointer-events-none absolute inset-0 rounded-xl peer-focus-visible:ring-3 peer-focus-visible:ring-indigo-400/60" />
              <Star
                aria-hidden="true"
                className={cn(
                  'size-9 transition-colors',
                  star <= shown ? 'fill-amber-400 text-amber-400' : 'fill-transparent text-slate-300',
                )}
              />
            </label>
          )
        })}
      </div>
      <p className="h-5 text-sm text-muted-foreground" aria-hidden="true">
        {shown > 0 ? STAR_LABELS[shown - 1] : ''}
      </p>
    </div>
  )
}

export default StarRating
