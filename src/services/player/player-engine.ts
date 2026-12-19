//Независимый механизм управления воспроизведением музыки.

import type { IPlaybackService } from '../../interfaces/playback-service.interface'
import type { IPlaybackAdapter } from '../../interfaces/playback-adapter.interface'
import type { IPlaybackAdapterFactory } from '../../interfaces/playback-adapter-factory.interface'
import type { IPlayerEngine, PlayerStateListener } from '../../interfaces/player-engine.interface'
import type { PlayerState } from '../../types/player-state'
import { getPlaybackErrorMessage } from './playback-error'

interface PlayerEngineDependencies {
  playbackService: IPlaybackService
  adapterFactory: IPlaybackAdapterFactory
}

function createInitialState(volume = 1): PlayerState {
  return {
    trackId: null,
    status: 'idle',
    position: 0,
    duration: 0,
    volume,
    error: null,
  }
}

export function createPlayerEngine({
  playbackService,
  adapterFactory,
}: PlayerEngineDependencies): IPlayerEngine {
  let state = createInitialState()

  let activeAdapter: IPlaybackAdapter | null = null
  let unsubscribeAdapter: (() => void) | null = null
  let revision = 0

  const listeners = new Set<PlayerStateListener>()

  //Обновление состояния и уведомление подписчиков.
  function updateState(patch: Partial<PlayerState>): void {
    state = { ...state, ...patch }

    listeners.forEach((listener) => listener(state))
  }

  //Освобождение ресурсов предыдущего адаптера.
  function releaseAdapter(): void {
    const adapter = activeAdapter

    activeAdapter = null

    unsubscribeAdapter?.()
    unsubscribeAdapter = null

    adapter?.dispose()
  }

  //Обработка ошибок воспроизведения и освобождение ресурсов адаптера.
  function handleError(error: unknown): void {
    revision++

    releaseAdapter()

    updateState({
      status: 'error',
      error: getPlaybackErrorMessage(error),
    })
  }

  //Подключение событий активного адаптера.
  function bindAdapter(adapter: IPlaybackAdapter): void {
    unsubscribeAdapter = adapter.subscribe((event) => {
      if (activeAdapter !== adapter) {
        return
      }

      switch (event.type) {
        case 'playing':
          updateState({
            status: 'playing',
            error: null,
          })
          break

        case 'paused':
          updateState({ status: 'paused' })
          break

        case 'progress':
          updateState({ position: event.position })
          break

        case 'duration':
          updateState({ duration: event.duration })
          break

        case 'ended':
          updateState({ status: 'ended' })
          break

        case 'error':
          handleError(new Error(event.message))
          break
      }
    })
  }

  //Получение источника и загрузка композиции.
  async function load(trackId: string): Promise<void> {
    const currentRevision = ++revision

    releaseAdapter()

    updateState({
      trackId,
      status: 'loading',
      position: 0,
      duration: 0,
      error: null,
    })

    try {
      const response = await playbackService.resolve(trackId)

      if (currentRevision !== revision) {
        return
      }

      const adapter = adapterFactory.create(response.playback)

      activeAdapter = adapter

      bindAdapter(adapter)

      await adapter.load(response.playback)

      if (currentRevision !== revision) {
        return
      }

      adapter.setVolume(state.volume)

      if (state.status === 'loading') {
        updateState({ status: 'ready' })
      }
    } catch (error) {
      if (currentRevision !== revision) {
        return
      }

      handleError(error)

      throw error
    }
  }

  //Запуск воспроизведения.
  async function play(): Promise<void> {
    const adapter = activeAdapter

    if (
      !adapter ||
      state.status === 'loading' ||
      state.status === 'error'
    ) {
      return
    }

    try {
      await adapter.play()
    } catch (error) {
      if (activeAdapter !== adapter) {
        return
      }

      handleError(error)

      throw error
    }
  }

  //Приостановка воспроизведения.
  function pause(): void {
    if (state.status === 'playing') {
      activeAdapter?.pause()
    }
  }

  //Перемотка композиции.
  function seek(position: number): void {
    if (
      !activeAdapter ||
      !Number.isFinite(position) ||
      state.status === 'loading' ||
      state.status === 'error'
    ) {
      return
    }

    const nextPosition = Math.max(
      0,
      state.duration > 0
        ? Math.min(position, state.duration)
        : position,
    )

    activeAdapter.seek(nextPosition)
  }

  //Установка громкости в диапазоне от 0 до 1.
  function setVolume(volume: number): void {
    if (!Number.isFinite(volume)) {
      return
    }

    const nextVolume = Math.min(1, Math.max(0, volume))

    updateState({ volume: nextVolume })

    if (state.status !== 'loading') {
      activeAdapter?.setVolume(nextVolume)
    }
  }

  //Подписка на изменения состояния.
  function subscribe(listener: PlayerStateListener): () => void {
    listeners.add(listener)

    return () => {
      listeners.delete(listener)
    }
  }

  //Освобождение ресурсов механизма воспроизведения.
  //Сброс воспроизведения с сохранением подписчиков.
  function reset(): void {
    revision++

    releaseAdapter()

    updateState(createInitialState(state.volume))
  }

  //Полное освобождение ресурсов механизма воспроизведения.
  function dispose(): void {
    reset()

    listeners.clear()
  }
  return {
    getState: () => state,
    load,
    play,
    pause,
    seek,
    setVolume,
    subscribe,
    reset,
    dispose,
  }
}