//HTTP-запросы для получения источника воспроизведения.

import { httpClient } from '../clients/http-client'

import type { PlaybackResolveResponse } from '../../types/playback-api'

export async function resolvePlayback(
  trackId: string,
): Promise<PlaybackResolveResponse> {
  const response = await httpClient.get<PlaybackResolveResponse>(
    `/playback/tracks/${encodeURIComponent(trackId)}/resolve`,
  )

  return response.data
}