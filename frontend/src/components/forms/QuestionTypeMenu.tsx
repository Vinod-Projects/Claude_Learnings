import { Plus } from 'lucide-react'
import { QUESTION_TYPE_META } from '@/components/forms/questionTypes'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { QUESTION_TYPES, type QuestionType } from '@/types/api'

export interface QuestionTypeMenuProps {
  onSelect: (type: QuestionType) => void
  disabled?: boolean
}

/** "Add question" button opening a menu of question types. */
export function QuestionTypeMenu({ onSelect, disabled }: QuestionTypeMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button variant="outline" className="h-10 w-full border-dashed">
          <Plus aria-hidden="true" />
          Add question
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64" align="center">
        <DropdownMenuLabel>Question type</DropdownMenuLabel>
        {QUESTION_TYPES.map((type) => {
          const meta = QUESTION_TYPE_META[type]
          const Icon = meta.icon
          return (
            <DropdownMenuItem key={type} onSelect={() => onSelect(type)} className="py-2">
              <Icon className="text-indigo-600" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="font-medium">{meta.label}</span>
                <span className="text-xs text-muted-foreground">{meta.description}</span>
              </div>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default QuestionTypeMenu
