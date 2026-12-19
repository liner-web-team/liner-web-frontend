//Независимый механизм управления воспроизведением музыки.

import type { IPlaybackService } from '../../interfaces/playback-service.interface'
import type { IPlaybackAdapter } from '../../interfaces/playback-adapter.interface'
import type { IPlaybackAdapterFactory } from '../../interfaces/playback-adapter-factory.interface'
import type { IPlayerEngine, PlaybackLoadOptions, PlayerStateListener } from '../../interfaces/player-engine.interface'
import type { PlayerState } from '../../types/player-state'
import type { RecordPlaybackEventRequest } from '../../types/playback-api'
import { PlaybackEventTracker } from './playback-event-tracker'
import { getPlaybackErrorMessage } from './playback-error'

interface PlayerEngineDependencies {
  playbackService: IPlaybackService
  adapterFactory: IPlaybackAdapterFactory
  onPlaybackEvent?: (event: RecordPlaybackEventRequest) => void
  now?: () => number
  createId?: () => string
}

// Создаёт начальное состояние плеера.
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

// Создаёт механизм воспроизведения и сбора статистики.
export function createPlayerEngine({
  playbackService,
  adapterFactory,
  onPlaybackEvent,
  now = () => performance.now(),
  createId = () => crypto.randomUUID(),
}: PlayerEngineDependencies): IPlayerEngine {
  let state = createInitialState()

  let activeAdapter: IPlaybackAdapter | null = null
  let unsubscribeAdapter: (() => void) | null = null
  let revision = 0

  const tracker = new PlaybackEventTracker({ now, createId })
  let loadOptions: PlaybackLoadOptions = {}
  let sample: { position: number; time: number } | null = null
  let pendingSeek = false
  let pausedAt: number | null = null

  // Завершает сбор статистики, не прерывая воспроизведение при ошибке.
  function finishTracking(): void {
    sample = null
    pendingSeek = false
    pausedAt = null
    try {
      const event = tracker.finish()
      if (event) onPlaybackEvent?.(event)
    } catch {
      tracker.reset()
    }
  }

  // Начинает учёт только после подтверждения воспроизведения адаптером.
  function startTracking(): void {
    try {
      if (pausedAt !== null && now() - pausedAt >= 30 * 60 * 1000) {
        finishTracking()
      }
      if (!tracker.hasActiveSession() && state.trackId) {
        tracker.start({
          ...loadOptions,
          trackId: state.trackId,
          ...(state.duration > 0 && { trackDurationMs: state.duration * 1000 }),
        })
      } else if (state.status === 'ended') {
        tracker.incrementLoopCount()
      }
      pausedAt = null
      sample = null
    } catch {
      tracker.reset()
    }
  }

  // Учитывает продвижение позиции, ограниченное прошедшим временем.
  function trackProgress(position: number): void {
    if (state.status !== 'playing' || pendingSeek || !Number.isFinite(position)) {
      sample = null
      return
    }
    const time = now()
    if (sample) {
      const elapsed = time - sample.time
      const advanced = (position - sample.position) * 1000
      if (elapsed > 0 && advanced > 0 && advanced <= elapsed + 1000) {
        tracker.addPlayedDuration(Math.min(advanced, elapsed))
      }
    }
    sample = { position, time }
  }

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

    finishTracking()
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
          if (state.status !== 'playing') startTracking()
          updateState({
            status: 'playing',
            error: null,
          })
          break

        case 'paused':
          sample = null
          pausedAt = now()
          updateState({ status: 'paused' })
          break

        case 'progress':
          trackProgress(event.position)
          updateState({ position: event.position })
          break

        case 'seek':
          if (event.position < state.position && state.status !== 'ended') {
            tracker.markSeekBackward()
          }
          pendingSeek = false
          sample = null
          updateState({ position: event.position })
          break

        case 'duration':
          tracker.updateTrackDuration(event.duration * 1000)
          updateState({ duration: event.duration })
          break

        case 'ended':
          sample = null
          tracker.markCompleted()
          updateState({ status: 'ended' })
          break

        case 'error':
          handleError(new Error(event.message))
          break
      }
    })
  }

  //Получение источника и загрузка композиции.
  async function load(trackId: string, options: PlaybackLoadOptions = {}): Promise<void> {
    const currentRevision = ++revision

    finishTracking()
    loadOptions = options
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

    if (nextPosition < state.position && state.status !== 'ended') {
      tracker.markSeekBackward()
    }
    sample = null
    pendingSeek = true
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

  // Завершает статистику последнего трека без изменения состояния плеера.
  function finishPlaybackSession(): void {
    if (state.status === 'ended') {
      finishTracking()
    }
  }

  //Сброс воспроизведения с сохранением подписчиков.
  function reset(): void {
    revision++

    finishTracking()
    releaseAdapter()

    tracker.reset()
    loadOptions = {}
    updateState(createInitialState(state.volume))
  }

  //Полное освобождение ресурсов механизма воспроизведения.
  function dispose(): void {
    reset()

    listeners.clear()
  }
  return {
    // Возвращает текущее состояние плеера.
    getState: () => state,
    load,
    play,
    pause,
    seek,
    setVolume,
    subscribe,
    finishPlaybackSession,
    reset,
    dispose,
  }
}