import { Check } from 'lucide-react'
import { FORM_TEMPLATES } from '@/components/forms/templates'
import { cn } from '@/lib/utils'
import type { FormTemplate } from '@/types/api'

export interface TemplatePickerProps {
  value: FormTemplate
  onChange: (template: FormTemplate) => void
}

const PREVIEW_COUNT = 3

/** Grid of template cards (radio group): icon, name, description and question preview. */
export function TemplatePicker({ value, onChange }: TemplatePickerProps) {
  return (
    <div role="radiogroup" aria-label="Template" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {FORM_TEMPLATES.map((template) => {
        const selected = value === template.id
        const Icon = template.icon
        const extra = template.preview.length - PREVIEW_COUNT
        return (
          <button
            key={template.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={template.name}
            onClick={() => onChange(template.id)}
            className={cn(
              'relative flex h-full flex-col gap-3 rounded-2xl border bg-white p-5 text-left shadow-sm transition-all outline-none',
              'focus-visible:ring-3 focus-visible:ring-indigo-500/40 hover:-translate-y-0.5 hover:shadow-md',
              selected ? 'border-indigo-500 ring-2 ring-indigo-500/30' : 'border-slate-200',
            )}
          >
            {selected && (
              <span className="absolute top-4 right-4 flex size-6 items-center justify-center rounded-full bg-indigo-600 text-white">
                <Check className="size-4" aria-hidden="true" />
              </span>
            )}
            <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-semibold text-slate-900">{template.name}</span>
              <span className="mt-0.5 block text-sm text-slate-500">{template.description}</span>
            </span>
            <ul className="mt-auto space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
              {template.preview.slice(0, PREVIEW_COUNT).map((label) => (
                <li key={label} className="truncate">
                  • {label}
                </li>
              ))}
              {extra > 0 && <li className="text-slate-400">+ {extra} more</li>}
            </ul>
          </button>
        )
      })}
    </div>
  )
}

export default TemplatePicker
