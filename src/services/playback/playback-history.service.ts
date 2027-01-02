// Сервис получения персональной истории прослушивания.

import { getPlaybackHistory } from '../../api/endpoints/playback.api'
import type { IPlaybackHistoryService } from '../../interfaces/playback-service.interface'

export const playbackHistoryService: IPlaybackHistoryService = {
  getHistory: getPlaybackHistory,
}