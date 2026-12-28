// Проверка формирования сообщений об ошибках воспроизведения.

import { describe, expect, it } from 'vitest'

import { HttpError } from '../../../src/api/clients/http-error'
import { getPlaybackErrorMessage } from '../../../src/services/player/playback-error'

describe('getPlaybackErrorMessage', () => {
  it.each([
    [401, 'Authorization required. Please sign in again.'],
    [403, 'Access to this track is restricted.'],
    [404, 'This track is unavailable.'],
    [422, 'This playback source is not supported.'],
    [429, 'Too many requests. Please try again later.'],
    [503, 'Playback service is temporarily unavailable.'],
  ])('handles HTTP status %i', (statusCode, expected) => {
    const error = new HttpError(
      statusCode,
      'HTTP_ERROR',
      'Server request failed.',
    )

    expect(getPlaybackErrorMessage(error)).toBe(expected)
  })

  it.each([
    [
      'NETWORK_ERROR',
      'Network connection failed. Check your internet connection.',
    ],
    [
      'TIMEOUT',
      'Playback request timed out. Please try again.',
    ],
    [
      'REQUEST_CANCELED',
      'Playback request was canceled.',
    ],
  ])('handles %s', (code, expected) => {
    const error = new HttpError(null, code, 'Request failed.')

    expect(getPlaybackErrorMessage(error)).toBe(expected)
  })

  it('handles unexpected HTTP errors', () => {
    const error = new HttpError(
      500,
      'INTERNAL_SERVER_ERROR',
      'Internal Server Error',
    )

    expect(getPlaybackErrorMessage(error)).toBe(
      'Unable to load this track. Please try again.',
    )
  })

  it('preserves playback adapter error messages', () => {
    const error = new Error('SoundCloud Widget playback failed')

    expect(getPlaybackErrorMessage(error)).toBe(error.message)
  })

  it.each([null, undefined, 'Unknown error', 123, {}])(
    'handles unknown error values: %s',
    (error) => {
      expect(getPlaybackErrorMessage(error)).toBe('Playback failed.')
    },
  )
})