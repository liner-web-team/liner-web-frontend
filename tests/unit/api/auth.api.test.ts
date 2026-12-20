import { beforeEach, describe, expect, it, vi } from 'vitest'
import { httpClient } from '../../../src/api/clients/http-client'
import { register, login, refresh, logout, getCurrentUser } from '../../../src/api/endpoints/auth.api'

vi.mock('../../../src/api/clients/http-client', () => ({
  httpClient: { post: vi.fn(), get: vi.fn() },
}))

const session = {
  accessToken: 'access-token',
  accessTokenExpiresAt: '2026-12-20T12:30:00Z',
  user: { id: 'user-1' },
}

describe('Auth API', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  //Проверяет контракт регистрации.
  it('registers a user', async () => {
    const payload = { email: 'test@example.com', password: 'password', username: 'test', displayName: 'Test' }
    const data = { userId: 'user-1' }
    vi.mocked(httpClient.post).mockResolvedValue({ data })
    expect(await register(payload)).toEqual(data)
    expect(httpClient.post).toHaveBeenCalledExactlyOnceWith('/auth/register', payload)
  })

  //Проверяет передачу Cookie при входе.
  it('logs in with credentials enabled', async () => {
    const payload = { email: 'test@example.com', password: 'password' }
    vi.mocked(httpClient.post).mockResolvedValue({ data: session })
    expect(await login(payload)).toEqual(session)
    expect(httpClient.post).toHaveBeenCalledExactlyOnceWith('/auth/login', payload, { withCredentials: true })
  })

  //Проверяет JSON-тело и передачу Cookie при обновлении сессии.
  it('refreshes with an empty JSON object and credentials enabled', async () => {
    vi.mocked(httpClient.post).mockResolvedValue({ data: session })
    expect(await refresh()).toEqual(session)
    expect(httpClient.post).toHaveBeenCalledExactlyOnceWith('/auth/refresh', {}, { withCredentials: true })
  })

  //Проверяет передачу ошибки обновления вызывающему сервису.
  it('propagates refresh errors', async () => {
    const error = new Error('Refresh failed')
    vi.mocked(httpClient.post).mockRejectedValue(error)
    await expect(refresh()).rejects.toBe(error)
    expect(httpClient.post).toHaveBeenCalledTimes(1)
  })

  //Проверяет завершение сессии через HttpOnly Cookie.
  it('logs out with an empty JSON object and credentials enabled', async () => {
    vi.mocked(httpClient.post).mockResolvedValue({ data: '', status: 204 })

    await expect(logout()).resolves.toBeUndefined()
    expect(httpClient.post).toHaveBeenCalledExactlyOnceWith(
      '/auth/logout', {}, { withCredentials: true },
    )
  })

  it('propagates logout errors without retrying', async () => {
    const error = new Error('Logout failed')
    vi.mocked(httpClient.post).mockRejectedValue(error)

    await expect(logout()).rejects.toBe(error)
    expect(httpClient.post).toHaveBeenCalledTimes(1)
  })

  //Проверяет контракт получения текущего пользователя.
  it('gets the current user', async () => {
    const data = { user: session.user }
    vi.mocked(httpClient.get).mockResolvedValue({ data })
    expect(await getCurrentUser()).toEqual(data)
    expect(httpClient.get).toHaveBeenCalledExactlyOnceWith('/auth/me')
  })
})
