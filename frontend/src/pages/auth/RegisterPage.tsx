import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { FormField } from '@/components/auth/FormField'
import { PASSWORD_MIN, registerSchema, type RegisterValues } from '@/components/auth/schemas'
import { GlassCard } from '@/components/ui/GlassCard'
import { GradientButton } from '@/components/ui/GradientButton'
import { useAuth } from '@/hooks/useAuth'
import { getErrorMessage } from '@/lib/api'

export default function RegisterPage() {
  const { register: registerAccount } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: '', email: '', password: '', confirm_password: '' },
  })

  const onSubmit = async (values: RegisterValues) => {
    try {
      const fullName = values.full_name.trim()
      await registerAccount({
        email: values.email.trim(),
        password: values.password,
        full_name: fullName || null,
      })
      toast.success('Welcome to FeedbackHub!')
      navigate('/dashboard', { replace: true })
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not create your account. Please try again.'))
    }
  }

  return (
    <GlassCard hoverable={false} padding="lg">
      <div className="mb-6 space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Create account</h1>
        <p className="text-sm text-muted-foreground">
          Start collecting customer feedback in minutes.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField
          label="Full name (optional)"
          autoComplete="name"
          placeholder="Jane Doe"
          error={errors.full_name?.message}
          {...register('full_name')}
        />
        <FormField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@business.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN} characters`}
          error={errors.password?.message}
          {...register('password')}
        />
        <FormField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm_password?.message}
          {...register('confirm_password')}
        />
        <GradientButton type="submit" size="lg" fullWidth loading={isSubmitting}>
          Create account
        </GradientButton>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          to="/login"
          state={location.state}
          className="font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
        >
          Log in
        </Link>
      </p>
    </GlassCard>
  )
}
