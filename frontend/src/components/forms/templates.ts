import { CalendarDays, FileText, ShoppingBag, UtensilsCrossed, Wrench, type LucideIcon } from 'lucide-react'
import type { FormTemplate } from '@/types/api'

export interface TemplateInfo {
  id: FormTemplate
  name: string
  description: string
  icon: LucideIcon
  /** Suggested form title. */
  defaultTitle: string
  /** Question labels (mirror of backend app/services/form_templates.py) for the picker preview. */
  preview: string[]
}

export const FORM_TEMPLATES: TemplateInfo[] = [
  {
    id: 'blank',
    name: 'Blank',
    description: 'Start with a single rating question and build your own.',
    icon: FileText,
    defaultTitle: 'Customer feedback',
    preview: ['How would you rate your experience?'],
  },
  {
    id: 'restaurant',
    name: 'Restaurant',
    description: 'Food, service and visit type for cafes and restaurants.',
    icon: UtensilsCrossed,
    defaultTitle: 'How was your meal?',
    preview: [
      'How would you rate your overall experience?',
      'How likely are you to recommend us?',
      'How did you dine with us today?',
      'What did you enjoy most?',
      'What could we improve?',
    ],
  },
  {
    id: 'retail',
    name: 'Retail',
    description: 'Shopping experience, product range and checkout.',
    icon: ShoppingBag,
    defaultTitle: 'How was your visit?',
    preview: [
      'How would you rate your shopping experience?',
      'How likely are you to recommend us?',
      'Did you find what you were looking for?',
      'What stood out today?',
      'Anything we could do better?',
    ],
  },
  {
    id: 'service',
    name: 'Service',
    description: 'Satisfaction and punctuality for appointments and jobs.',
    icon: Wrench,
    defaultTitle: 'How did we do?',
    preview: [
      'How satisfied are you with our service?',
      'How likely are you to recommend us?',
      'Was the job completed on time?',
      'Who helped you today?',
      'Tell us more about your experience',
    ],
  },
  {
    id: 'event',
    name: 'Event',
    description: 'Highlights and improvements after a workshop or event.',
    icon: CalendarDays,
    defaultTitle: 'Event feedback',
    preview: [
      'How would you rate the event overall?',
      'Which parts did you enjoy?',
      'How likely are you to attend our next event?',
      'What was the highlight for you?',
      'What should we change next time?',
    ],
  },
]
