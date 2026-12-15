//Глобальное состояние механизма воспроизведения музыки.

import { create } from 'zustand'

import { dependencies } from '../config/dependencies'

import type { IPlayerEngine } from '../interfaces/player-engine.interface'
import type { PlayerState } from '../types/player-state'

interface PlayerStore {
  playback: Readonly<PlayerState>

  connect: () => () => void

  load: (trackId: string) => Promise<void>

  play: () => Promise<void>

  pause: () => void

  seek: (position: number) => void

  setVolume: (volume: number) => void

  reset: () => void
}

//Фабрика хранилища с внедрением механизма воспроизведения.
export function createPlayerStore(playerEngine: IPlayerEngine) {
  return create<PlayerStore>((set) => ({
    playback: playerEngine.getState(),

    //Подключение к событиям механизма воспроизведения.
    connect: () => {
      const unsubscribe = playerEngine.subscribe((state) => {
        set({ playback: state })
      })

      set({ playback: playerEngine.getState() })

      return () => {
        unsubscribe()

        playerEngine.dispose()

        set({ playback: playerEngine.getState() })
      }
    },

    load: (trackId) => playerEngine.load(trackId),

    play: () => playerEngine.play(),

    pause: () => playerEngine.pause(),

    seek: (position) => playerEngine.seek(position),

    setVolume: (volume) => playerEngine.setVolume(volume),

    reset: () => playerEngine.reset(),
  }))
}

//Создание единственного экземпляра хранилища плеера.
export const usePlayerStore = createPlayerStore(
  dependencies.playerEngine,
)