//Контракт сервиса получения источника воспроизведения.

import type { PlaybackResolveResponse } from '../types/playback-api'

export interface IPlaybackService {
  resolve(trackId: string): Promise<PlaybackResolveResponse>
}