import { GradientButton, type GradientButtonProps } from '@/components/ui/GradientButton'
import { cn } from '@/lib/utils'

export interface SubmitFeedbackButtonProps extends Omit<GradientButtonProps, 'size' | 'fullWidth'> {
  /** Shows "Sending…" and a spinner. */
  sending?: boolean
}

/** The big full-width submit button of the public form (also shown in the builder's preview). */
export function SubmitFeedbackButton({ sending = false, className, ...props }: SubmitFeedbackButtonProps) {
  return (
    <GradientButton
      size="lg"
      fullWidth
      loading={sending}
      className={cn('h-14 rounded-2xl text-lg', className)}
      {...props}
    >
      {sending ? 'Sending…' : 'Submit feedback'}
    </GradientButton>
  )
}

export default SubmitFeedbackButton
