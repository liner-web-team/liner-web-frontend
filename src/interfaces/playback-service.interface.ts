// Контракт сервиса взаимодействия с Playback API.

import type {
  PlaybackHistoryQuery,
  PlaybackHistoryResponse,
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

// Контракт получения персональной истории прослушивания.
export interface IPlaybackHistoryService {
  getHistory(
    query?: PlaybackHistoryQuery,
    signal?: AbortSignal,
  ): Promise<PlaybackHistoryResponse>
}