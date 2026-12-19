// Контракт адаптера управления воспроизведением.

import type { PlaybackResolveResponse } from '../types/playback-api'

export type PlaybackAdapterEvent =
  | { type: 'playing' }
  | { type: 'paused' }
  | { type: 'progress'; position: number }
  | { type: 'seek'; position: number }
  | { type: 'duration'; duration: number }
  | { type: 'ended' }
  | { type: 'error'; message: string }

export type PlaybackAdapterListener = (
  event: PlaybackAdapterEvent,
) => void

export interface IPlaybackAdapter {
  // Загружает источник воспроизведения.
  load(playback: PlaybackResolveResponse['playback']): Promise<void>

  // Запускает воспроизведение.
  play(): Promise<void>

  // Приостанавливает воспроизведение.
  pause(): void

  // Перематывает композицию на указанную позицию.
  seek(position: number): void

  // Устанавливает громкость воспроизведения.
  setVolume(volume: number): void

  // Подписывает на события адаптера.
  subscribe(listener: PlaybackAdapterListener): () => void

  // Освобождает ресурсы адаптера.
  dispose(): void
}