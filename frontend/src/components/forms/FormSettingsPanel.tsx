import { LIMITS, type BuilderErrors, type BuilderSettings } from '@/components/forms/builderState'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

export interface FormSettingsPanelProps {
  settings: BuilderSettings
  onChange: (settings: BuilderSettings) => void
  errors?: BuilderErrors['settings']
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-sm text-red-600">
      {message}
    </p>
  )
}

/** Title, description, thank-you message, active and collect-contact switches. */
export function FormSettingsPanel({ settings, onChange, errors = {} }: FormSettingsPanelProps) {
  const set = <K extends keyof BuilderSettings>(key: K, value: BuilderSettings[K]) =>
    onChange({ ...settings, [key]: value })

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="builder-title">Title</Label>
        <Input
          id="builder-title"
          value={settings.title}
          maxLength={LIMITS.title}
          aria-invalid={Boolean(errors.title) || undefined}
          aria-describedby={errors.title ? 'builder-title-error' : undefined}
          onChange={(e) => set('title', e.target.value)}
        />
        <FieldError id="builder-title-error" message={errors.title} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="builder-description">
          Description <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="builder-description"
          value={settings.description}
          maxLength={LIMITS.description}
          rows={2}
          aria-invalid={Boolean(errors.description) || undefined}
          onChange={(e) => set('description', e.target.value)}
          placeholder="Shown under the title, e.g. “It takes 30 seconds.”"
        />
        <FieldError id="builder-description-error" message={errors.description} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="builder-thanks">Thank-you message</Label>
        <Input
          id="builder-thanks"
          value={settings.thank_you_message}
          maxLength={LIMITS.thankYou}
          aria-invalid={Boolean(errors.thank_you_message) || undefined}
          onChange={(e) => set('thank_you_message', e.target.value)}
        />
        <FieldError id="builder-thanks-error" message={errors.thank_you_message} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
          <Switch
            id="builder-active"
            checked={settings.is_active}
            onCheckedChange={(checked) => set('is_active', checked)}
            className="mt-0.5"
          />
          <div>
            <Label htmlFor="builder-active">Accepting responses</Label>
            <p className="mt-1 text-xs text-muted-foreground">Paused forms show a “closed” message.</p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
          <Switch
            id="builder-contact"
            checked={settings.collect_contact}
            onCheckedChange={(checked) => set('collect_contact', checked)}
            className="mt-0.5"
          />
          <div>
            <Label htmlFor="builder-contact">Ask for contact details</Label>
            <p className="mt-1 text-xs text-muted-foreground">Optional name and email fields.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default FormSettingsPanel
