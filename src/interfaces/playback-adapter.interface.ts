//Контракт адаптера управления воспроизведением.

import type { PlaybackResolveResponse } from '../types/playback-api'

export type PlaybackAdapterEvent =
  | { type: 'playing' }
  | { type: 'paused' }
  | { type: 'progress'; position: number }
  | { type: 'duration'; duration: number }
  | { type: 'ended' }
  | { type: 'error'; message: string }

export type PlaybackAdapterListener = (
  event: PlaybackAdapterEvent,
) => void

export interface IPlaybackAdapter {
  load(playback: PlaybackResolveResponse['playback']): Promise<void>

  play(): Promise<void>

  pause(): void

  seek(position: number): void

  setVolume(volume: number): void

  subscribe(listener: PlaybackAdapterListener): () => void

  dispose(): void
}