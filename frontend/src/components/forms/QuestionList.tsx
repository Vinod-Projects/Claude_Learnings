import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, ChevronUp, CircleAlert, GripVertical, Pencil, Trash2 } from 'lucide-react'
import {
  moveQuestion,
  moveQuestionByKey,
  removeQuestion,
  type BuilderQuestion,
} from '@/components/forms/builderState'
import { QuestionEditor } from '@/components/forms/QuestionEditor'
import { QUESTION_TYPE_META } from '@/components/forms/questionTypes'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface QuestionListProps {
  questions: BuilderQuestion[]
  onChange: (questions: BuilderQuestion[]) => void
  /** Error messages keyed by question key. */
  errors?: Record<string, string>
  /** Key of the question whose editor is open. */
  expandedKey: string | null
  onExpandedChange: (key: string | null) => void
}

/** Reorderable (drag handle or up/down buttons) list of questions with inline editors. */
export function QuestionList({ questions, onChange, errors = {}, expandedKey, onExpandedChange }: QuestionListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) {
      onChange(moveQuestionByKey(questions, String(active.id), String(over.id)))
    }
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={questions.map((q) => q.key)} strategy={verticalListSortingStrategy}>
        <ol className="space-y-3" aria-label="Questions">
          {questions.map((question, index) => (
            <SortableQuestionItem
              key={question.key}
              question={question}
              index={index}
              total={questions.length}
              error={errors[question.key]}
              expanded={expandedKey === question.key}
              onToggle={() => onExpandedChange(expandedKey === question.key ? null : question.key)}
              onChange={(updated) => onChange(questions.map((q) => (q.key === updated.key ? updated : q)))}
              onMove={(to) => onChange(moveQuestion(questions, index, to))}
              onRemove={() => {
                onChange(removeQuestion(questions, question.key))
                if (expandedKey === question.key) onExpandedChange(null)
              }}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}

interface SortableQuestionItemProps {
  question: BuilderQuestion
  index: number
  total: number
  error?: string
  expanded: boolean
  onToggle: () => void
  onChange: (question: BuilderQuestion) => void
  onMove: (to: number) => void
  onRemove: () => void
}

function SortableQuestionItem({
  question,
  index,
  total,
  error,
  expanded,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: SortableQuestionItemProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: question.key,
  })
  const meta = QUESTION_TYPE_META[question.type]
  const Icon = meta.icon
  const title = question.label.trim() || 'Untitled question'
  const editorId = `question-editor-${question.key}`

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid="question-item"
      className={cn(
        'rounded-xl border bg-white shadow-sm transition-shadow',
        error ? 'border-red-300' : 'border-slate-200',
        expanded && 'ring-2 ring-indigo-500/20',
        isDragging && 'relative z-10 shadow-lg',
      )}
    >
      <div className="flex items-center gap-1 p-2">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder question ${index + 1}`}
          className="flex size-8 cursor-grab touch-none items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
        >
          <GripVertical className="size-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={editorId}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-slate-50"
        >
          <span className="w-5 shrink-0 text-right text-sm text-slate-400">{index + 1}.</span>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-indigo-50 text-indigo-600" title={meta.label}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-slate-900">
              {title}
              {question.required && <span className="ml-0.5 text-red-500">*</span>}
            </span>
            <span className="block text-xs text-slate-500">{meta.label}</span>
          </span>
          {error && <CircleAlert className="size-4 shrink-0 text-red-500" aria-label="Has errors" />}
          <Pencil className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        </button>

        <div className="flex shrink-0 items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Move question ${index + 1} up`}
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            <ChevronUp aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Move question ${index + 1} down`}
            disabled={index === total - 1}
            onClick={() => onMove(index + 1)}
          >
            <ChevronDown aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete question ${index + 1}`}
            disabled={total <= 1}
            title={total <= 1 ? 'A form needs at least one question' : undefined}
            onClick={onRemove}
            className="text-slate-500 hover:text-red-600"
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>

      {expanded && (
        <div id={editorId} className="border-t border-slate-100 p-4">
          <QuestionEditor question={question} onChange={onChange} error={error} />
        </div>
      )}
      {!expanded && error && <p className="px-4 pb-3 text-sm text-red-600">{error}</p>}
    </li>
  )
}

export default QuestionList
