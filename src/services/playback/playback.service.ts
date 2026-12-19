// Сервис взаимодействия с Playback API через Liner Web Backend.

import * as playbackApi from '../../api/endpoints/playback.api'

import type { IPlaybackService } from '../../interfaces/playback-service.interface'

export const playbackService: IPlaybackService = {
  // Получает источник воспроизведения композиции.
  resolve: playbackApi.resolvePlayback,

  // Отправляет статистику прослушивания композиции.
  recordEvent: playbackApi.recordPlaybackEvent,
}