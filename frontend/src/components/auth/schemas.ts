import { z } from 'zod'

/** Mirrors backend limits (contract section 3, Auth). */
export const PASSWORD_MIN = 8
/** bcrypt only uses the first 72 bytes, so the backend rejects longer passwords (UTF-8 bytes, not characters). */
export const PASSWORD_MAX_BYTES = 72
export const FULL_NAME_MAX = 100

const email = z.email('Enter a valid email address')

/** Length of a string in UTF-8 bytes ("é" is 2 bytes, most emoji are 4). */
export function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length
}

const newPassword = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
  .refine((v) => utf8Length(v) <= PASSWORD_MAX_BYTES, {
    message: `Password is too long (max ${PASSWORD_MAX_BYTES} bytes; accented letters and emoji use 2-4 bytes each)`,
  })

const fullName = z.string().max(FULL_NAME_MAX, `Name must be at most ${FULL_NAME_MAX} characters`)

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
})
export type LoginValues = z.infer<typeof loginSchema>

export const registerSchema = z
  .object({
    full_name: fullName,
    email,
    password: newPassword,
    confirm_password: z.string().min(1, 'Please confirm your password'),
  })
  .refine((v) => v.password === v.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  })
export type RegisterValues = z.infer<typeof registerSchema>

export const profileSchema = z.object({ full_name: fullName })
export type ProfileValues = z.infer<typeof profileSchema>

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Current password is required'),
    new_password: newPassword,
    confirm_password: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((v) => v.new_password === v.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  })
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>
