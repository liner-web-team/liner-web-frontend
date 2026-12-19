// HTTP-запросы для взаимодействия с Playback API.

import { httpClient } from '../clients/http-client'

import type {
  PlaybackResolveResponse,
  RecordPlaybackEventRequest,
} from '../../types/playback-api'

// Получает источник воспроизведения композиции.
export async function resolvePlayback(
  trackId: string,
): Promise<PlaybackResolveResponse> {
  const response = await httpClient.get<PlaybackResolveResponse>(
    `/playback/tracks/${encodeURIComponent(trackId)}/resolve`,
  )

  return response.data
}

// Отправляет статистику с токеном соответствующей сессии авторизации.
export async function recordPlaybackEvent(
  event: RecordPlaybackEventRequest,
  accessToken?: string,
): Promise<void> {
  await httpClient.post<void>(
    '/v1/me/playback/events',
    event,
    {
      ...(accessToken && {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }),
    },
  )
}