// Хранилище состояния музыкального плеера.

import { create } from 'zustand'

import { dependencies } from '../config/dependencies'

import type {
  IPlayerEngine,
  PlaybackLoadOptions,
} from '../interfaces/player-engine.interface'

import type { PlayerState } from '../types/player-state'

type PlayerStore = {
  playback: Readonly<PlayerState>
  connect: () => () => void
  load: (trackId: string, options?: PlaybackLoadOptions) => Promise<void>
  play: () => Promise<void>
  pause: () => void
  seek: (position: number) => void
  setVolume: (volume: number) => void
  finishPlaybackSession: () => void
  reset: () => void
}

// Создаёт хранилище с внедрённым механизмом воспроизведения.
export function createPlayerStore(playerEngine: IPlayerEngine) {
  return create<PlayerStore>((set) => ({
    playback: playerEngine.getState(),

    // Подключает хранилище к изменениям состояния плеера.
    connect: () => {
      const unsubscribe = playerEngine.subscribe((playback) => {
        set({ playback })
      })

      set({ playback: playerEngine.getState() })

      return () => {
        unsubscribe()
        playerEngine.dispose()
        set({ playback: playerEngine.getState() })
      }
    },

    // Загружает композицию и дополнительные данные статистики.
    load: (trackId, options) =>
      options === undefined
        ? playerEngine.load(trackId)
        : playerEngine.load(trackId, options),

    // Запускает воспроизведение.
    play: () => playerEngine.play(),

    // Приостанавливает воспроизведение.
    pause: () => playerEngine.pause(),

    // Изменяет позицию воспроизведения.
    seek: (position) => playerEngine.seek(position),

    // Устанавливает громкость.
    setVolume: (volume) => playerEngine.setVolume(volume),

    // Завершает текущую сессию сбора статистики.
    finishPlaybackSession: () => playerEngine.finishPlaybackSession(),

    // Сбрасывает состояние плеера.
    reset: () => playerEngine.reset(),
  }))
}

// Глобальный экземпляр хранилища плеера.
export const usePlayerStore = createPlayerStore(
  dependencies.playerEngine,
)