import {
  AlignLeft,
  CircleDot,
  Gauge,
  ListChecks,
  Star,
  Type,
  type LucideIcon,
} from 'lucide-react'
import type { QuestionType } from '@/types/api'

export interface QuestionTypeMeta {
  label: string
  description: string
  icon: LucideIcon
  /** Default label for a newly added question of this type. */
  defaultLabel: string
}

export const QUESTION_TYPE_META: Record<QuestionType, QuestionTypeMeta> = {
  rating: {
    label: 'Star rating',
    description: '1 to 5 stars',
    icon: Star,
    defaultLabel: 'How would you rate your experience?',
  },
  nps: {
    label: 'NPS (0-10)',
    description: 'Likelihood to recommend',
    icon: Gauge,
    defaultLabel: 'How likely are you to recommend us to a friend?',
  },
  short_text: {
    label: 'Short text',
    description: 'One line answer',
    icon: Type,
    defaultLabel: 'Your answer',
  },
  long_text: {
    label: 'Long text',
    description: 'Paragraph answer',
    icon: AlignLeft,
    defaultLabel: 'Tell us more',
  },
  single_choice: {
    label: 'Single choice',
    description: 'Pick one option',
    icon: CircleDot,
    defaultLabel: 'Choose one',
  },
  multi_choice: {
    label: 'Multiple choice',
    description: 'Pick any options',
    icon: ListChecks,
    defaultLabel: 'Choose all that apply',
  },
}

export function isChoiceType(type: QuestionType): boolean {
  return type === 'single_choice' || type === 'multi_choice'
}
