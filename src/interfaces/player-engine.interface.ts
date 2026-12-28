// Контракт механизма воспроизведения музыки.

import type { PlayerState } from '../types/player-state'

import type {
  PlaybackContext,
  PlaybackTrackSnapshot,
} from '../types/playback-api'

// Дополнительные данные для сессии воспроизведения.
export interface PlaybackLoadOptions {
  trackSnapshot?: PlaybackTrackSnapshot
  trackDurationMs?: number
  context?: PlaybackContext
}

// Обработчик изменения состояния плеера.
export type PlayerStateListener = (
  state: Readonly<PlayerState>,
) => void

export interface IPlayerEngine {
  // Возвращает текущее состояние плеера.
  getState(): Readonly<PlayerState>

  // Загружает композицию для воспроизведения.
  load(trackId: string, options?: PlaybackLoadOptions): Promise<void>

  // Запускает или продолжает воспроизведение.
  play(): Promise<void>

  // Приостанавливает воспроизведение.
  pause(): void

  // Изменяет позицию воспроизведения.
  seek(position: number): void

  // Устанавливает громкость.
  setVolume(volume: number): void

  // Подписывает на изменения состояния плеера.
  subscribe(listener: PlayerStateListener): () => void

  // Завершает текущую сессию сбора статистики.
  finishPlaybackSession(): void

  // Сбрасывает состояние плеера.
  reset(): void

  // Освобождает ресурсы плеера.
  dispose(): void
}