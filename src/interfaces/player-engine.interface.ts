//Контракт механизма управления воспроизведением.

import type { PlayerState } from '../types/player-state'

export type PlayerStateListener = (state: Readonly<PlayerState>) => void

export interface IPlayerEngine {
  getState(): Readonly<PlayerState>

  load(trackId: string): Promise<void>

  play(): Promise<void>

  pause(): void

  seek(position: number): void

  setVolume(volume: number): void

  subscribe(listener: PlayerStateListener): () => void
  reset(): void
  dispose(): void
  dispose(): void
}