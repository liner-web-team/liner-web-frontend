// Формирование пользовательских сообщений об ошибках воспроизведения.

import { HttpError } from '../../api/clients/http-error'

export function getPlaybackErrorMessage(error: unknown): string {
  if (error instanceof HttpError) {
    switch (error.statusCode) {
      case 401:
        return 'Authorization required. Please sign in again.'

      case 403:
        return 'Access to this track is restricted.'

      case 404:
        return 'This track is unavailable.'

      case 422:
        return 'This playback source is not supported.'

      case 429:
        return 'Too many requests. Please try again later.'

      case 503:
        return 'Playback service is temporarily unavailable.'
    }

    switch (error.code) {
      case 'NETWORK_ERROR':
        return 'Network connection failed. Check your internet connection.'

      case 'TIMEOUT':
        return 'Playback request timed out. Please try again.'

      case 'REQUEST_CANCELED':
        return 'Playback request was canceled.'
    }

    return 'Unable to load this track. Please try again.'
  }

  return error instanceof Error
    ? error.message
    : 'Playback failed.'
}