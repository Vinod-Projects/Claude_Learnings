export interface ContactValue {
  name: string
  email: string
}

export interface ContactFieldsProps {
  value: ContactValue
  onChange: (value: ContactValue) => void
  emailError?: string
}

const FIELD =
  'h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-base outline-none transition-colors placeholder:text-slate-400 focus-visible:border-indigo-400 focus-visible:ring-3 focus-visible:ring-indigo-400/30 aria-invalid:border-red-400'

/** Optional name + email, shown only when the form collects contact details. */
export function ContactFields({ value, onChange, emailError }: ContactFieldsProps) {
  return (
    <fieldset className="space-y-4">
      <legend className="text-base font-semibold text-foreground">
        Your details <span className="font-normal text-muted-foreground">(optional)</span>
      </legend>
      <div className="space-y-1.5">
        <label htmlFor="respondent-name" className="text-sm font-medium text-slate-700">
          Name
        </label>
        <input
          id="respondent-name"
          type="text"
          autoComplete="name"
          maxLength={100}
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
          className={FIELD}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="respondent-email" className="text-sm font-medium text-slate-700">
          Email
        </label>
        <input
          id="respondent-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={255}
          value={value.email}
          onChange={(e) => onChange({ ...value, email: e.target.value })}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? 'respondent-email-error' : undefined}
          className={FIELD}
        />
        {emailError && (
          <p id="respondent-email-error" className="text-sm text-red-600">
            {emailError}
          </p>
        )}
      </div>
    </fieldset>
  )
}

export default ContactFields
