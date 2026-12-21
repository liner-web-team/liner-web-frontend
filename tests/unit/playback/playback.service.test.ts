//Модульные тесты сервиса получения источника воспроизведения.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as playbackApi from '../../../src/api/endpoints/playback.api'
import { HttpError } from '../../../src/api/clients/http-error'
import { playbackService } from '../../../src/services/playback/playback.service'

import type { PlaybackResolveResponse, RecordPlaybackEventRequest } from '../../../src/types/playback-api'

vi.mock('../../../src/api/endpoints/playback.api')

describe('Playback Service', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('resolves SoundCloud embed playback', async () => {
    const response: PlaybackResolveResponse = {
      trackId: 'sc:2080701555',
      playback: {
        type: 'embed',
        source: 'soundcloud',
        url: 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F2080701555',
      },
    }

    vi.mocked(playbackApi.resolvePlayback).mockResolvedValue(response)

    const result = await playbackService.resolve(response.trackId)

    expect(playbackApi.resolvePlayback).toHaveBeenCalledWith(
      response.trackId,
    )

    expect(result).toEqual(response)
  })

  it('returns direct audio playback response', async () => {
    const response: PlaybackResolveResponse = {
      trackId: 'r2:test-track',
      playback: {
        type: 'audio',
        source: 'r2',
        url: 'https://example.com/audio.mp3',
        protocol: 'progressive',
        mimeType: 'audio/mpeg',
      },
    }

    vi.mocked(playbackApi.resolvePlayback).mockResolvedValue(response)

    const result = await playbackService.resolve(response.trackId)

    expect(result).toEqual(response)
  })

  it('propagates unauthorized errors', async () => {
    const error = new HttpError(
      401,
      'UNAUTHORIZED',
      'Access token is required',
    )

    vi.mocked(playbackApi.resolvePlayback).mockRejectedValue(error)

    await expect(
      playbackService.resolve('sc:2080701555'),
    ).rejects.toBe(error)
  })

  it('propagates unsupported playback errors', async () => {
    const error = new HttpError(
      422,
      'PLAYBACK_UNSUPPORTED',
      'Playback is not supported',
    )

    vi.mocked(playbackApi.resolvePlayback).mockRejectedValue(error)

    await expect(
      playbackService.resolve('B_HSa1dEL9s'),
    ).rejects.toBe(error)
  })

  const event: RecordPlaybackEventRequest = {
    playbackSessionId: 'playback-session-1',
    listeningSessionId: 'listening-session-1',
    trackId: 'sc:2080701555',
    playedDurationMs: 60000,
    completionRate: 0.5,
  }

  it('delegates playback event recording to the API', async () => {
    vi.mocked(playbackApi.recordPlaybackEvent).mockResolvedValue(undefined)
    await expect(playbackService.recordEvent(event)).resolves.toBeUndefined()
    expect(playbackApi.recordPlaybackEvent).toHaveBeenCalledExactlyOnceWith(event)
  })

  it('propagates playback event recording errors', async () => {
    const error = new HttpError(409, 'PLAYBACK_EVENT_CONFLICT', 'Conflict')
    vi.mocked(playbackApi.recordPlaybackEvent).mockRejectedValue(error)
    await expect(playbackService.recordEvent(event)).rejects.toBe(error)
  })
})
