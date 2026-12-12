import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { FormField } from '@/components/auth/FormField'
import { profileSchema, type ProfileValues } from '@/components/auth/schemas'
import { GradientButton } from '@/components/ui/GradientButton'
import { getErrorMessage } from '@/lib/api'
import { authService } from '@/services/authService'
import type { User } from '@/types/api'

interface ProfileFormProps {
  user: User
  onUpdated: (user: User) => void
}

/** Edit the signed-in user's display name (PUT /auth/me). */
export function ProfileForm({ user, onUpdated }: ProfileFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: user.full_name ?? '' },
  })

  const onSubmit = async (values: ProfileValues) => {
    try {
      const updated = await authService.updateMe({ full_name: values.full_name.trim() || null })
      onUpdated(updated)
      reset({ full_name: updated.full_name ?? '' })
      toast.success('Profile updated')
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not update your profile.'))
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <FormField
        label="Full name"
        autoComplete="name"
        placeholder="Jane Doe"
        error={errors.full_name?.message}
        {...register('full_name')}
      />
      <div className="flex justify-end">
        <GradientButton type="submit" loading={isSubmitting} disabled={!isDirty}>
          Save changes
        </GradientButton>
      </div>
    </form>
  )
}

export default ProfileForm
