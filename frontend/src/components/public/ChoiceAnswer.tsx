import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ChoiceAnswerProps {
  name: string
  options: string[]
  multiple: boolean
  value: string[]
  onChange: (value: string[]) => void
  labelledBy?: string
  describedBy?: string
  invalid?: boolean
}

/** Single choice (radio cards) or multi choice (checkbox cards) with full-width tap targets. */
export function ChoiceAnswer({
  name,
  options,
  multiple,
  value,
  onChange,
  labelledBy,
  describedBy,
  invalid,
}: ChoiceAnswerProps) {
  function toggle(option: string) {
    if (!multiple) {
      onChange([option])
      return
    }
    onChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option])
  }

  return (
    <div
      role={multiple ? 'group' : 'radiogroup'}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      className="grid gap-2"
    >
      {options.map((option, index) => {
        const id = `${name}-${index}`
        const checked = value.includes(option)
        return (
          <label key={option} htmlFor={id} className="block cursor-pointer">
            <input
              id={id}
              type={multiple ? 'checkbox' : 'radio'}
              name={name}
              value={option}
              checked={checked}
              onChange={() => toggle(option)}
              className="peer sr-only"
            />
            <span
              className={cn(
                'flex min-h-12 items-center gap-3 rounded-xl border px-4 py-3 text-base transition-colors',
                'peer-focus-visible:ring-3 peer-focus-visible:ring-indigo-400/60',
                checked
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center border transition-colors',
                  multiple ? 'rounded-md' : 'rounded-full',
                  checked ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white',
                )}
              >
                {checked && <Check className="size-3.5" strokeWidth={3} />}
              </span>
              {option}
            </span>
          </label>
        )
      })}
    </div>
  )
}

export default ChoiceAnswer
