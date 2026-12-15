//Сервис получения источника воспроизведения через Liner Web Backend.

import * as playbackApi from '../../api/endpoints/playback.api'

import type { IPlaybackService } from '../../interfaces/playback-service.interface'

export const playbackService: IPlaybackService = {
  resolve: playbackApi.resolvePlayback,
}