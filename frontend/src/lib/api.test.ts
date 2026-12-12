import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'
import { getErrorMessage, getErrorStatus } from '@/lib/api'

function httpError(status: number, data: unknown, headers: Record<string, string> = {}): AxiosError {
  return new AxiosError('Request failed', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers,
    config: { headers: new AxiosHeaders() },
    data,
  })
}

describe('getErrorMessage', () => {
  it("shows the backend's 429 detail (with Retry-After)", () => {
    const err = httpError(429, { detail: 'Too many requests. Please try again later.' }, { 'retry-after': '60' })
    expect(getErrorMessage(err)).toBe('Too many requests. Please try again later.')
    expect(getErrorStatus(err)).toBe(429)
  })

  it('falls back to a friendly 429 message when the body has no detail', () => {
    expect(getErrorMessage(httpError(429, 'rate limited'))).toBe('Too many requests. Please wait a moment and try again.')
  })

  it('formats 422 validation errors', () => {
    const err = httpError(422, { detail: [{ loc: ['body', 'email'], msg: 'Value error, invalid email', type: 'value_error' }] })
    expect(getErrorMessage(err)).toBe('email: invalid email')
  })

  it('reports network errors', () => {
    expect(getErrorMessage(new AxiosError('Network Error'))).toBe('Cannot reach the server. Check your connection and try again.')
  })
})
