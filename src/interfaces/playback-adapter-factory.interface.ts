//Контракт фабрики создания адаптеров воспроизведения.

import type { IPlaybackAdapter } from './playback-adapter.interface'
import type { PlaybackResolveResponse } from '../types/playback-api'

export interface IPlaybackAdapterFactory {
  create(
    playback: PlaybackResolveResponse['playback'],
  ): IPlaybackAdapter
}