// Контракт сервиса взаимодействия с Playback API.

import type {
  PlaybackResolveResponse,
  RecordPlaybackEventRequest,
} from '../types/playback-api'

export interface IPlaybackService {
  // Получает источник воспроизведения композиции.
  resolve(trackId: string): Promise<PlaybackResolveResponse>

  // Отправляет статистику с токеном соответствующей сессии авторизации.
  recordEvent(
    event: RecordPlaybackEventRequest,
    accessToken?: string,
  ): Promise<void>
}