// Unit-тесты HTTP-клиента и автоматической подстановки JWT.

import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  httpClient,
  setAccessTokenProvider,
  setSessionRefreshProvider,
} from '../../../src/api/clients/http-client'

const adapter: AxiosAdapter = async (config) => ({
  data: {
    authorization: config.headers.get('Authorization') ?? null,
  },
  status: 200,
  statusText: 'OK',
  headers: new AxiosHeaders(),
  config,
})

describe('HTTP Client', () => {
  afterEach(() => {
    setAccessTokenProvider(() => null)
  })

  it('automatically attaches an access token', async () => {
    setAccessTokenProvider(() => 'test-token')

    const response = await httpClient.get('/auth/me', { adapter })

    expect(response.data.authorization).toBe('Bearer test-token')
  })

  it('does not attach authorization without an access token', async () => {
    setAccessTokenProvider(() => null)

    const response = await httpClient.get('/health', { adapter })

    expect(response.data.authorization).toBeNull()
  })

  it('preserves an explicitly provided authorization header', async () => {
    setAccessTokenProvider(() => 'test-token')

    const response = await httpClient.get('/auth/me', {
      adapter,
      headers: {
        Authorization: 'Bearer custom-token',
      },
    })

    expect(response.data.authorization).toBe('Bearer custom-token')
  })

  it('uses the latest access token for every request', async () => {
    let token = 'first-token'

    setAccessTokenProvider(() => token)

    const first = await httpClient.get('/auth/me', { adapter })

    token = 'second-token'

    const second = await httpClient.get('/auth/me', { adapter })

    expect(first.data.authorization).toBe('Bearer first-token')
    expect(second.data.authorization).toBe('Bearer second-token')
  })

  it('stops attaching authorization after session removal', async () => {
    let token: string | null = 'test-token'

    setAccessTokenProvider(() => token)

    const first = await httpClient.get('/auth/me', { adapter })

    token = null

    const second = await httpClient.get('/auth/me', { adapter })

    expect(first.data.authorization).toBe('Bearer test-token')
    expect(second.data.authorization).toBeNull()
  })
})

//Создаёт адаптер, отклоняющий запрос с заданным HTTP-статусом.
function rejectingAdapter(status: number): AxiosAdapter {
  return async (config) => {
    throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, undefined, {
      data: {}, status, statusText: 'Error', headers: new AxiosHeaders(), config,
    })
  }
}

describe('HTTP Client refresh', () => {
  afterEach(() => {
    setAccessTokenProvider(() => null)
    setSessionRefreshProvider(async () => false, () => null)
  })

  //Настраивает управляемую сессию для проверки interceptor.
  function setup() {
    let token = 'old-token'
    let identity = 1
    const refresh = vi.fn(async () => { token = 'new-token'; return true })
    setAccessTokenProvider(() => token)
    setSessionRefreshProvider(refresh, () => identity)
    return { refresh, setToken: (value: string) => { token = value }, changeIdentity: () => { identity++ } }
  }

  it('refreshes and retries with the new token', async () => {
    const { refresh } = setup()
    const request = vi.fn<AxiosAdapter>().mockImplementationOnce(rejectingAdapter(401)).mockImplementation(adapter)
    const result = await httpClient.get('/auth/me', { adapter: request })
    expect(result.data.authorization).toBe('Bearer new-token')
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('does not retry a second 401', async () => {
    const { refresh } = setup()
    const request = vi.fn(rejectingAdapter(401))
    await expect(httpClient.get('/auth/me', { adapter: request })).rejects.toMatchObject({ statusCode: 401 })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledTimes(2)
  })

  it.each(['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'])('does not refresh %s', async (url) => {
    const { refresh } = setup()
    const request = vi.fn(rejectingAdapter(401))
    await expect(httpClient.post(url, {}, { adapter: request })).rejects.toMatchObject({ statusCode: 401 })
    expect(refresh).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('does not attach the current access token to logout', async () => {
    setup()
    const result = await httpClient.post('/auth/logout', {}, {
      withCredentials: true,
      adapter,
    })

    expect(result.data.authorization).toBeNull()
  })

  it('does not refresh explicit authorization', async () => {
    const { refresh } = setup()
    await expect(httpClient.post('/v1/me/playback/events', {}, { adapter: rejectingAdapter(401), headers: { Authorization: 'Bearer explicit' } })).rejects.toMatchObject({ statusCode: 401 })
    expect(refresh).not.toHaveBeenCalled()
  })

  it('does not refresh a 503', async () => {
    const { refresh } = setup()
    await expect(httpClient.get('/auth/me', { adapter: rejectingAdapter(503) })).rejects.toMatchObject({ statusCode: 503 })
    expect(refresh).not.toHaveBeenCalled()
  })

  it('does not retry when refresh fails', async () => {
    const { refresh } = setup()
    refresh.mockResolvedValue(false)
    const request = vi.fn(rejectingAdapter(401))
    await expect(httpClient.get('/auth/me', { adapter: request })).rejects.toMatchObject({ statusCode: 401 })
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('uses an already updated token without another refresh', async () => {
    const { refresh, setToken } = setup()
    const request = vi.fn<AxiosAdapter>().mockImplementationOnce(async (config) => {
      setToken('new-token')
      return rejectingAdapter(401)(config)
    }).mockImplementation(adapter)
    const result = await httpClient.get('/auth/me', { adapter: request })
    expect(result.data.authorization).toBe('Bearer new-token')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('does not refresh after session identity changes', async () => {
    const { refresh, changeIdentity } = setup()
    await expect(httpClient.get('/auth/me', { adapter: async (config) => {
      changeIdentity()
      return rejectingAdapter(401)(config)
    } })).rejects.toMatchObject({ statusCode: 401 })
    expect(refresh).not.toHaveBeenCalled()
  })

  it('does not retry after identity changes during refresh', async () => {
    const { refresh, changeIdentity } = setup()
    refresh.mockImplementation(async () => { changeIdentity(); return true })
    const request = vi.fn(rejectingAdapter(401))
    await expect(httpClient.get('/auth/me', { adapter: request })).rejects.toMatchObject({ statusCode: 401 })
    expect(request).toHaveBeenCalledTimes(1)
  })
})
