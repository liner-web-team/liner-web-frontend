//Модульные тесты HTTP-запросов Playback API.

import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'

import {
  httpClient,
  setAccessTokenProvider,
} from '../../../src/api/clients/http-client'

import { resolvePlayback, recordPlaybackEvent, getPlaybackHistory } from '../../../src/api/endpoints/playback.api'

import type { PlaybackResolveResponse, RecordPlaybackEventRequest } from '../../../src/types/playback-api'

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

  const event: RecordPlaybackEventRequest = {
    playbackSessionId: 'playback-session-1',
    listeningSessionId: 'listening-session-1',
    trackId: 'sc:2080701555',
    playedDurationMs: 60000,
    completionRate: 0.5,
  }

  it('posts playback events with JWT and accepts HTTP 204', async () => {
    setAccessTokenProvider(() => 'test-token')
    httpClient.defaults.adapter = async (config) => {
      expect(config.method).toBe('post')
      expect(config.url).toBe('/v1/me/playback/events')
      expect(config.headers.get('Authorization')).toBe('Bearer test-token')
      expect(JSON.parse(config.data)).toEqual(event)
      return { data: '', status: 204, statusText: 'No Content', headers: new AxiosHeaders(), config }
    }
    await expect(recordPlaybackEvent(event)).resolves.toBeUndefined()
  })

  it('normalizes playback event conflict errors', async () => {
    httpClient.defaults.adapter = async (config) => {
      throw new AxiosError('Conflict', 'ERR_BAD_REQUEST', config, undefined, {
        data: { statusCode: 409, code: 'PLAYBACK_EVENT_CONFLICT', message: 'Conflict' },
        status: 409, statusText: 'Conflict', headers: new AxiosHeaders(), config,
      })
    }
    await expect(recordPlaybackEvent(event)).rejects.toMatchObject({
      name: 'HttpError', statusCode: 409, code: 'PLAYBACK_EVENT_CONFLICT',
    })
  })
  // Проверяет сохранение JWT при смене аккаунта до отправки запроса.
  it('preserves the previous account token after account switch', async () => {
    let token = 'previous-token'
    setAccessTokenProvider(() => token)
    httpClient.defaults.adapter = async (config) => {
      expect(config.headers.get('Authorization')).toBe('Bearer previous-token')
      return { data: '', status: 204, statusText: 'No Content', headers: new AxiosHeaders(), config }
    }
    const request = recordPlaybackEvent(event, token)
    token = 'new-token'
    await expect(request).resolves.toBeUndefined()
  })

  // Проверяет отсутствие повторной отправки с JWT другого аккаунта.
  it('does not retry unauthorized playback events with a new token', async () => {
    let token = 'previous-token'
    let calls = 0
    setAccessTokenProvider(() => token)
    httpClient.defaults.adapter = async (config) => {
      calls += 1
      expect(config.headers.get('Authorization')).toBe('Bearer previous-token')
      token = 'new-token'
      throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
        data: { statusCode: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' },
        status: 401, statusText: 'Unauthorized', headers: new AxiosHeaders(), config,
      })
    }
    await expect(recordPlaybackEvent(event, token)).rejects.toMatchObject({
      name: 'HttpError', statusCode: 401, code: 'UNAUTHORIZED',
    })
    expect(calls).toBe(1)
  })
})


describe('Playback History API', () => {
  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter
    setAccessTokenProvider(() => null)
  })

  it('requests authorized playback history with pagination', async () => {
    setAccessTokenProvider(() => 'test-token')

    const controller = new AbortController()
    const cursor = 'a0000000-0000-4000-8000-000000000001'

    const history = {
      items: [],
      nextCursor: null,
    }

    httpClient.defaults.adapter = async (config) => {
      expect(config.method).toBe('get')
      expect(config.url).toBe('/v1/me/history')
      expect(config.headers.get('Authorization')).toBe('Bearer test-token')
      expect(config.params).toEqual({ limit: 30, cursor })
      expect(config.signal).toBe(controller.signal)

      return {
        data: history,
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      }
    }

    await expect(
      getPlaybackHistory({ limit: 30, cursor }, controller.signal),
    ).resolves.toEqual(history)
  })

  it('returns an empty history', async () => {
    httpClient.defaults.adapter = async (config) => ({
      data: { items: [], nextCursor: null },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    })

    await expect(getPlaybackHistory()).resolves.toEqual({
      items: [],
      nextCursor: null,
    })
  })

  it('normalizes history server errors', async () => {
    httpClient.defaults.adapter = async (config) => {
      throw new AxiosError(
        'Internal Server Error',
        'ERR_BAD_RESPONSE',
        config,
        undefined,
        {
          data: {
            statusCode: 500,
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Internal Server Error',
          },
          status: 500,
          statusText: 'Internal Server Error',
          headers: new AxiosHeaders(),
          config,
        },
      )
    }

    await expect(getPlaybackHistory()).rejects.toMatchObject({
      name: 'HttpError',
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
    })
  })
})
