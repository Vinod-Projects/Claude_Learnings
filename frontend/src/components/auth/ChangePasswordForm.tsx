import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { FormField } from '@/components/auth/FormField'
import {
  changePasswordSchema,
  PASSWORD_MIN,
  type ChangePasswordValues,
} from '@/components/auth/schemas'
import { GradientButton } from '@/components/ui/GradientButton'
import { getErrorMessage } from '@/lib/api'
import { authService } from '@/services/authService'

const EMPTY: ChangePasswordValues = { current_password: '', new_password: '', confirm_password: '' }

/** Change password: requires the current password (PUT /auth/me). */
export function ChangePasswordForm() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY,
  })

  const onSubmit = async (values: ChangePasswordValues) => {
    try {
      await authService.updateMe({
        current_password: values.current_password,
        new_password: values.new_password,
      })
      reset(EMPTY)
      toast.success('Password changed')
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not change your password.'))
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <FormField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.current_password?.message}
        {...register('current_password')}
      />
      <FormField
        label="New password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN} characters`}
        error={errors.new_password?.message}
        {...register('new_password')}
      />
      <FormField
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        error={errors.confirm_password?.message}
        {...register('confirm_password')}
      />
      <div className="flex justify-end">
        <GradientButton type="submit" loading={isSubmitting}>
          Change password
        </GradientButton>
      </div>
    </form>
  )
}

export default ChangePasswordForm
