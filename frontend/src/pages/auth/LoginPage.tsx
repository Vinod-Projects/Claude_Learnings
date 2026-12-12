import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { FormField } from '@/components/auth/FormField'
import { loginSchema, type LoginValues } from '@/components/auth/schemas'
import { GlassCard } from '@/components/ui/GlassCard'
import { GradientButton } from '@/components/ui/GradientButton'
import { useAuth } from '@/hooks/useAuth'
import { getErrorMessage } from '@/lib/api'

interface FromState {
  from?: { pathname?: string; search?: string }
}

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = async (values: LoginValues) => {
    try {
      await login({ email: values.email.trim(), password: values.password })
      const from = (location.state as FromState | null)?.from
      const target = from?.pathname ? `${from.pathname}${from.search ?? ''}` : '/dashboard'
      navigate(target, { replace: true })
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not log in. Please try again.'))
    }
  }

  return (
    <GlassCard hoverable={false} padding="lg">
      <div className="mb-6 space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Log in</h1>
        <p className="text-sm text-muted-foreground">Welcome back. Sign in to see your feedback.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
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
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <GradientButton type="submit" size="lg" fullWidth loading={isSubmitting}>
          Log in
        </GradientButton>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to FeedbackHub?{' '}
        <Link
          to="/register"
          state={location.state}
          className="font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </GlassCard>
  )
}
