import { describe, expect, it } from 'vitest'
import { changePasswordSchema, PASSWORD_MAX_BYTES, registerSchema, utf8Length } from '@/components/auth/schemas'

const TOO_LONG = /Password is too long \(max 72 bytes/

function register(password: string) {
  return registerSchema.safeParse({ full_name: '', email: 'a@b.com', password, confirm_password: password })
}

function changePassword(password: string) {
  return changePasswordSchema.safeParse({ current_password: 'old-password', new_password: password, confirm_password: password })
}

function messages(result: ReturnType<typeof register> | ReturnType<typeof changePassword>): string[] {
  return result.success ? [] : result.error.issues.map((i) => i.message)
}

describe('password length (UTF-8 bytes)', () => {
  it('counts bytes, not characters', () => {
    expect(PASSWORD_MAX_BYTES).toBe(72)
    expect(utf8Length('abc')).toBe(3)
    expect(utf8Length('é')).toBe(2)
    expect(utf8Length('密')).toBe(3)
    expect(utf8Length('🔒')).toBe(4)
  })

  it('accepts exactly 72 bytes and rejects 73', () => {
    expect(register('a'.repeat(72)).success).toBe(true)
    expect(messages(register('a'.repeat(73)))).toEqual([expect.stringMatching(TOO_LONG)])
  })

  it('rejects a multibyte password that is short in characters but over 72 bytes', () => {
    const password = '密码'.repeat(13) // 26 characters, 78 bytes
    expect(password).toHaveLength(26)
    expect(utf8Length(password)).toBe(78)
    expect(messages(register(password))).toEqual([expect.stringMatching(TOO_LONG)])
    expect(messages(changePassword(password))).toEqual([expect.stringMatching(TOO_LONG)])
  })

  it('accepts a multibyte password within 72 bytes', () => {
    const password = '🔒'.repeat(18) // 72 bytes
    expect(register(password).success).toBe(true)
    expect(changePassword(password).success).toBe(true)
  })

  it('still requires at least 8 characters', () => {
    expect(messages(register('short'))).toEqual(['Password must be at least 8 characters'])
    expect(messages(changePassword('short'))).toEqual(['Password must be at least 8 characters'])
  })
})
