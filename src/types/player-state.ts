//Модели состояния механизма воспроизведения.

export type PlaybackStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'ended'
  | 'error'

export interface PlayerState {
  trackId: string | null
  status: PlaybackStatus
  position: number
  duration: number
  volume: number
  error: string | null
}