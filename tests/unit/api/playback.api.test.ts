//Модульные тесты HTTP-запросов Playback API.

import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'

import {
  httpClient,
  setAccessTokenProvider,
} from '../../../src/api/clients/http-client'

import { resolvePlayback } from '../../../src/api/endpoints/playback.api'

import type { PlaybackResolveResponse } from '../../../src/types/playback-api'

const originalAdapter = httpClient.defaults.adapter

const playbackResponse: PlaybackResolveResponse = {
  trackId: 'sc:2080701555',
  playback: {
    type: 'embed',
    source: 'soundcloud',
    url: 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F2080701555&auto_play=false',
  },
}

describe('Playback API', () => {
  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter
    setAccessTokenProvider(() => null)
  })

  it('sends an authorized playback resolve request', async () => {
    setAccessTokenProvider(() => 'test-token')

    const adapter: AxiosAdapter = async (config) => {
      expect(config.method).toBe('get')

      expect(config.url).toBe(
        '/playback/tracks/sc%3A2080701555/resolve',
      )

      expect(config.headers.get('Authorization')).toBe(
        'Bearer test-token',
      )

      return {
        data: playbackResponse,
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      }
    }

    httpClient.defaults.adapter = adapter

    const result = await resolvePlayback('sc:2080701555')

    expect(result).toEqual(playbackResponse)
  })

  it.each([
    {
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Access token is required',
    },
    {
      status: 422,
      code: 'PLAYBACK_UNSUPPORTED',
      message: 'Playback is not supported',
    },
  ])('normalizes HTTP $status errors', async (error) => {
    const adapter: AxiosAdapter = async (config) => {
      throw new AxiosError(
        error.message,
        'ERR_BAD_REQUEST',
        config,
        undefined,
        {
          data: {
            statusCode: error.status,
            code: error.code,
            message: error.message,
          },
          status: error.status,
          statusText: error.message,
          headers: new AxiosHeaders(),
          config,
        },
      )
    }

    httpClient.defaults.adapter = adapter

    await expect(
      resolvePlayback('sc:2080701555'),
    ).rejects.toMatchObject({
      name: 'HttpError',
      statusCode: error.status,
      code: error.code,
      message: error.message,
    })
  })
})