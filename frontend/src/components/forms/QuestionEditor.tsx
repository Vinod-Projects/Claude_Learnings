import { Plus, X } from 'lucide-react'
import { useId } from 'react'
import {
  addOption,
  changeQuestionType,
  LIMITS,
  MAX_OPTIONS,
  MIN_OPTIONS,
  removeOption,
  updateOption,
  type BuilderQuestion,
} from '@/components/forms/builderState'
import { isChoiceType, QUESTION_TYPE_META } from '@/components/forms/questionTypes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { QUESTION_TYPES, type QuestionType } from '@/types/api'

export interface QuestionEditorProps {
  question: BuilderQuestion
  onChange: (question: BuilderQuestion) => void
  error?: string
}

/** Edit one question: text, help text, type, required flag and choice options. */
export function QuestionEditor({ question, onChange, error }: QuestionEditorProps) {
  const id = useId()
  const set = (patch: Partial<BuilderQuestion>) => onChange({ ...question, ...patch })
  const options = question.options ?? []

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-label`}>Question</Label>
        <Input
          id={`${id}-label`}
          value={question.label}
          maxLength={LIMITS.label}
          aria-invalid={Boolean(error && !question.label.trim()) || undefined}
          onChange={(e) => set({ label: e.target.value })}
          placeholder="What would you like to ask?"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-help`}>
          Help text <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id={`${id}-help`}
          value={question.help_text}
          maxLength={LIMITS.helpText}
          onChange={(e) => set({ help_text: e.target.value })}
          placeholder="Extra context shown under the question"
        />
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-44 flex-1 space-y-1.5">
          <Label htmlFor={`${id}-type`}>Type</Label>
          <select
            id={`${id}-type`}
            value={question.type}
            onChange={(e) => onChange(changeQuestionType(question, e.target.value as QuestionType))}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_META[t].label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex h-8 items-center gap-2">
          <Switch
            id={`${id}-required`}
            checked={question.required}
            onCheckedChange={(checked) => set({ required: checked })}
          />
          <Label htmlFor={`${id}-required`}>Required</Label>
        </div>
      </div>

      {isChoiceType(question.type) && (
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium">
            Options <span className="font-normal text-muted-foreground">({MIN_OPTIONS}-{MAX_OPTIONS})</span>
          </legend>
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                value={option}
                maxLength={LIMITS.option}
                aria-label={`Option ${index + 1}`}
                onChange={(e) => set({ options: updateOption(options, index, e.target.value) })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove option ${index + 1}`}
                disabled={options.length <= MIN_OPTIONS}
                onClick={() => set({ options: removeOption(options, index) })}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={options.length >= MAX_OPTIONS}
            onClick={() => set({ options: addOption(options) })}
          >
            <Plus aria-hidden="true" />
            Add option
          </Button>
        </fieldset>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

export default QuestionEditor
