// Unit-тесты сервиса реальной авторизации Liner Web Frontend.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as authApi from '../../../src/api/endpoints/auth.api'
import { HttpError } from '../../../src/api/clients/http-error'
import { authService } from '../../../src/services/auth/auth.service'

vi.mock('../../../src/api/endpoints/auth.api')

const loginResponse = {
  user: {
    id: 'user-1',
  },
  accessToken: 'test-access-token',
  accessTokenExpiresAt: '2030-01-01T12:00:00.000Z',
}

const signInPayload = {
  email: 'test@example.com',
  password: 'password123',
}

const signUpPayload = {
  ...signInPayload,
  username: 'test_user',
  confirmPassword: 'password123',
}

describe('Auth Service', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('returns user and session after successful sign-in', async () => {
    vi.mocked(authApi.login).mockResolvedValue(loginResponse)

    const result = await authService.signIn(signInPayload)

    expect(authApi.login).toHaveBeenCalledWith(signInPayload)

    expect(result).toEqual({
      ok: true,
      user: {
        id: 'user-1',
      },
      session: {
        accessToken: loginResponse.accessToken,
        accessTokenExpiresAt: loginResponse.accessTokenExpiresAt,
      },
    })
  })

  it('returns an error when sign-in fails', async () => {
    vi.mocked(authApi.login).mockRejectedValue(
      new HttpError(401, 'UNAUTHORIZED', 'Invalid credentials'),
    )

    const result = await authService.signIn(signInPayload)

    expect(result).toEqual({
      ok: false,
      message: 'Invalid credentials',
      statusCode: 401,
      code: 'UNAUTHORIZED',
    })
  })

  it('registers a user and automatically signs in', async () => {
    vi.mocked(authApi.register).mockResolvedValue({
      userId: 'user-1',
    })

    vi.mocked(authApi.login).mockResolvedValue(loginResponse)

    const result = await authService.signUp(signUpPayload)

    expect(authApi.register).toHaveBeenCalledWith({
      username: 'test_user',
      displayName: 'test_user',
      email: signUpPayload.email,
      password: signUpPayload.password,
    })

    expect(authApi.login).toHaveBeenCalledWith(signInPayload)

    expect(result.ok).toBe(true)
  })

  it('does not sign in when registration fails', async () => {
    vi.mocked(authApi.register).mockRejectedValue(
      new HttpError(409, 'CONFLICT', 'Email already registered'),
    )

    const result = await authService.signUp(signUpPayload)

    expect(result).toEqual({
      ok: false,
      message: 'Email already registered',
      statusCode: 409,
      code: 'CONFLICT',
    })

    expect(authApi.login).not.toHaveBeenCalled()
  })

  it('handles sign-in failure after successful registration', async () => {
    vi.mocked(authApi.register).mockResolvedValue({
      userId: 'user-1',
    })

    vi.mocked(authApi.login).mockRejectedValue(
      new HttpError(500, 'INTERNAL_SERVER_ERROR', 'Server error'),
    )

    const result = await authService.signUp(signUpPayload)

    expect(result).toEqual({
      ok: false,
      message: 'Account created successfully. Please sign in manually.',
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
    })
  })
  //Проверяет преобразование ответа обновления сессии.
  it('returns refreshed user and session', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue(loginResponse)

    expect(await authService.refresh()).toEqual({
      ok: true,
      user: loginResponse.user,
      session: {
        accessToken: loginResponse.accessToken,
        accessTokenExpiresAt: loginResponse.accessTokenExpiresAt,
      },
    })
    expect(authApi.refresh).toHaveBeenCalledTimes(1)
    expect(authApi.refresh).toHaveBeenCalledWith()
  })

  //Проверяет сохранение статуса и кода ошибки обновления.
  it.each([
    [401, 'INVALID_REFRESH_TOKEN'],
    [500, 'INTERNAL_SERVER_ERROR'],
    [503, 'SERVICE_UNAVAILABLE'],
    [null, 'NETWORK_ERROR'],
    [null, 'TIMEOUT'],
    [null, 'REQUEST_CANCELED'],
  ] as const)('preserves refresh failure %s %s', async (statusCode, code) => {
    vi.mocked(authApi.refresh).mockRejectedValue(
      new HttpError(statusCode, code, 'Refresh failed'),
    )

    expect(await authService.refresh()).toEqual({
      ok: false,
      message: 'Refresh failed',
      statusCode,
      code,
    })
  })

  it('completes logout through the auth API', async () => {
    vi.mocked(authApi.logout).mockResolvedValue(undefined)

    await expect(authService.logout()).resolves.toBeUndefined()
    expect(authApi.logout).toHaveBeenCalledExactlyOnceWith()
  })

  it('propagates logout failure for the store to handle', async () => {
    const error = new HttpError(500, 'INTERNAL_SERVER_ERROR', 'Logout failed')
    vi.mocked(authApi.logout).mockRejectedValue(error)

    await expect(authService.logout()).rejects.toBe(error)
    expect(authApi.logout).toHaveBeenCalledTimes(1)
  })
})
