//Адаптер воспроизведения музыки через SoundCloud Widget.

import { loadSoundCloudWidgetApi } from './soundcloud-widget.loader'

import type {
  IPlaybackAdapter,
  PlaybackAdapterEvent,
  PlaybackAdapterListener,
} from '../../../interfaces/playback-adapter.interface'

import type { PlaybackResolveResponse } from '../../../types/playback-api'

import type {
  SoundCloudWidget,
  SoundCloudWidgetApi,
} from '../../../types/soundcloud-widget'

const WIDGET_TIMEOUT = 15_000

interface SoundCloudWidgetAdapterDependencies {
  getHost: () => HTMLElement | null
  loadApi?: () => Promise<SoundCloudWidgetApi>
}

export function createSoundCloudWidgetAdapter({
  getHost,
  loadApi = loadSoundCloudWidgetApi,
}: SoundCloudWidgetAdapterDependencies): IPlaybackAdapter {
  let iframe: HTMLIFrameElement | null = null
  let widget: SoundCloudWidget | null = null

  let ready = false
  let disposed = false
  let loadStarted = false

  let cancelLoading: (() => void) | null = null

  const listeners = new Set<PlaybackAdapterListener>()
  const boundEvents = new Set<string>()

  //Передача событий механизму воспроизведения.
  function emit(event: PlaybackAdapterEvent): void {
    if (disposed) {
      return
    }

    listeners.forEach((listener) => listener(event))
  }

  //Подписка на события SoundCloud Widget.
  function bind(
    eventName: string,
    listener: (event: unknown) => void,
  ): void {
    boundEvents.add(eventName)

    widget?.bind(eventName, listener)
  }

  //Получение продолжительности композиции.
  function updateDuration(): void {
    widget?.getDuration((duration) => {
      if (Number.isFinite(duration) && duration >= 0) {
        emit({
          type: 'duration',
          duration: duration / 1000,
        })
      }
    })
  }

  // Преобразует позицию композиции в секунды и передаёт событие.
  function handlePosition(
    event: unknown,
    type: 'progress' | 'seek',
  ): void {
    if (
      typeof event !== 'object' ||
      event === null ||
      !('currentPosition' in event)
    ) {
      return
    }

    const position = event.currentPosition

    if (
      typeof position !== 'number' ||
      !Number.isFinite(position) ||
      position < 0
    ) {
      return
    }

    emit({
      type,
      position: position / 1000,
    })
  }

  //Загрузка встроенного проигрывателя SoundCloud.
  async function load(
    playback: PlaybackResolveResponse['playback'],
  ): Promise<void> {
    if (disposed || loadStarted) {
      throw new Error('SoundCloud Widget adapter is unavailable')
    }

    if (
      playback.type !== 'embed' ||
      playback.source !== 'soundcloud'
    ) {
      throw new Error('Unsupported SoundCloud playback type')
    }

    const url = new URL(playback.url)

    if (
      url.origin !== 'https://w.soundcloud.com' ||
      url.pathname !== '/player/' ||
      url.username ||
      url.password
    ) {
      throw new Error('Invalid SoundCloud Widget URL')
    }

    loadStarted = true

    try {
      const api = await loadApi()

      if (disposed) {
        throw new Error('SoundCloud Widget adapter was disposed')
      }

      const host = getHost()

      if (!host) {
        throw new Error('SoundCloud Widget container is unavailable')
      }

      iframe = document.createElement('iframe')

      iframe.title = 'SoundCloud Player'
      iframe.width = '100%'
      iframe.height = '166'
      iframe.allow = 'autoplay'
      iframe.style.border = '0'
      iframe.style.display = 'block'

      iframe.src = url.toString()

      host.appendChild(iframe)

      widget = api.Widget(iframe)

      const events = api.Widget.Events

      await new Promise<void>((resolve, reject) => {
        let settled = false

        //Завершение ожидания готовности проигрывателя.
        function finish(error?: Error): void {
          if (settled) {
            return
          }

          settled = true

          window.clearTimeout(timeout)

          cancelLoading = null

          if (error) {
            reject(error)
          } else {
            resolve()
          }
        }

        const timeout = window.setTimeout(() => {
          finish(new Error('SoundCloud Widget loading timed out'))
        }, WIDGET_TIMEOUT)

        cancelLoading = () => {
          finish(new Error('SoundCloud Widget loading cancelled'))
        }

        try {
          bind(events.PLAY, () => {
            emit({ type: 'playing' })
            updateDuration()
          })

          bind(events.PAUSE, () => {
            emit({ type: 'paused' })
          })

          bind(events.FINISH, () => {
            emit({ type: 'ended' })
          })

          bind(events.PLAY_PROGRESS, (event) => {
            handlePosition(event, 'progress')
          })

          bind(events.SEEK, (event) => {
            handlePosition(event, 'seek')
          })

          bind(events.ERROR, () => {
            const message = 'SoundCloud Widget playback failed'

            if (!ready) {
              finish(new Error(message))
              return
            }

            emit({
              type: 'error',
              message,
            })
          })

          bind(events.READY, () => {
            if (disposed || settled) {
              return
            }

            ready = true

            updateDuration()

            finish()
          })
        } catch (error) {
          finish(
            error instanceof Error
              ? error
              : new Error('SoundCloud Widget initialization failed'),
          )
        }
      })
    } catch (error) {
      dispose()

      throw error
    }
  }

  //Запуск воспроизведения.
  async function play(): Promise<void> {
    if (!widget || !ready || disposed) {
      throw new Error('SoundCloud Widget is not ready')
    }

    widget.play()
  }

  //Приостановка воспроизведения.
  function pause(): void {
    if (ready && !disposed) {
      widget?.pause()
    }
  }

  //Перемотка с преобразованием секунд в миллисекунды.
  function seek(position: number): void {
    if (
      ready &&
      !disposed &&
      Number.isFinite(position)
    ) {
      widget?.seekTo(Math.max(0, position) * 1000)
    }
  }

  //Преобразование громкости из диапазона 0–1 в 0–100.
  function setVolume(volume: number): void {
    if (
      ready &&
      !disposed &&
      Number.isFinite(volume)
    ) {
      widget?.setVolume(
        Math.min(1, Math.max(0, volume)) * 100,
      )
    }
  }

  //Подписка на события адаптера.
  function subscribe(
    listener: PlaybackAdapterListener,
  ): () => void {
    listeners.add(listener)

    return () => {
      listeners.delete(listener)
    }
  }

  //Освобождение ресурсов встроенного проигрывателя.
  function dispose(): void {
    if (disposed) {
      return
    }

    disposed = true
    ready = false

    cancelLoading?.()
    cancelLoading = null

    try {
      boundEvents.forEach((eventName) => {
        widget?.unbind(eventName)
      })
    } finally {
      boundEvents.clear()

      iframe?.remove()

      iframe = null
      widget = null

      listeners.clear()
    }
  }

  return {
    load,
    play,
    pause,
    seek,
    setVolume,
    subscribe,
    dispose,
  }
}