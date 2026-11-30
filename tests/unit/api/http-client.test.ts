// Unit-тесты HTTP-клиента и автоматической подстановки JWT.

import { AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'

import {
  httpClient,
  setAccessTokenProvider,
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