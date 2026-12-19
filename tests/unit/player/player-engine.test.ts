//Модульные тесты механизма управления воспроизведением.

import { describe, expect, it, vi } from 'vitest'

import { HttpError } from '../../../src/api/clients/http-error'
import { createPlayerEngine } from '../../../src/services/player/player-engine'

import type {
  IPlaybackAdapter,
  PlaybackAdapterEvent,
  PlaybackAdapterListener,
} from '../../../src/interfaces/playback-adapter.interface'

import type { PlaybackResolveResponse } from '../../../src/types/playback-api'

const trackId = 'sc:2080701555'

const response: PlaybackResolveResponse = {
  trackId,
  playback: {
    type: 'embed',
    source: 'soundcloud',
    url: 'https://w.soundcloud.com/player/?url=test',
  },
}

//Создание тестового адаптера воспроизведения.
function createTestAdapter() {
  const listeners = new Set<PlaybackAdapterListener>()

  const adapter = {
    load: vi.fn<IPlaybackAdapter['load']>().mockResolvedValue(undefined),

    play: vi.fn<IPlaybackAdapter['play']>().mockResolvedValue(undefined),

    pause: vi.fn<IPlaybackAdapter['pause']>(),

    seek: vi.fn<IPlaybackAdapter['seek']>(),

    setVolume: vi.fn<IPlaybackAdapter['setVolume']>(),

    subscribe: vi.fn<IPlaybackAdapter['subscribe']>((listener) => {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    }),

    dispose: vi.fn<IPlaybackAdapter['dispose']>(),
  }

  function emit(event: PlaybackAdapterEvent): void {
    listeners.forEach((listener) => listener(event))
  }

  return { adapter, emit }
}

//Подготовка механизма воспроизведения и его зависимостей.
function createTestEngine() {
  const { adapter, emit } = createTestAdapter()

  const playbackService = {
    resolve: vi.fn<(id: string) => Promise<PlaybackResolveResponse>>()
      .mockResolvedValue(response),
  }

  const adapterFactory = {
    create: vi.fn().mockReturnValue(adapter),
  }

  const engine = createPlayerEngine({
    playbackService,
    adapterFactory,
  })

  return {
    engine,
    adapter,
    emit,
    playbackService,
    adapterFactory,
  }
}

describe('Player Engine', () => {
  it('has the correct initial state', () => {
    const { engine } = createTestEngine()

    expect(engine.getState()).toEqual({
      trackId: null,
      status: 'idle',
      position: 0,
      duration: 0,
      volume: 1,
      error: null,
    })
  })

  it('resolves and loads a track', async () => {
    const {
      engine,
      adapter,
      playbackService,
      adapterFactory,
    } = createTestEngine()

    await engine.load(trackId)

    expect(playbackService.resolve).toHaveBeenCalledWith(trackId)

    expect(adapterFactory.create).toHaveBeenCalledWith(
      response.playback,
    )

    expect(adapter.load).toHaveBeenCalledWith(response.playback)

    expect(adapter.setVolume).toHaveBeenCalledWith(1)

    expect(engine.getState()).toMatchObject({
      trackId,
      status: 'ready',
      error: null,
    })
  })

  it('plays and pauses a track', async () => {
    const { engine, adapter, emit } = createTestEngine()

    await engine.load(trackId)
    await engine.play()

    expect(adapter.play).toHaveBeenCalledOnce()

    emit({ type: 'playing' })

    expect(engine.getState().status).toBe('playing')

    engine.pause()

    expect(adapter.pause).toHaveBeenCalledOnce()

    emit({ type: 'paused' })

    expect(engine.getState().status).toBe('paused')
  })

  it('updates playback progress and duration', async () => {
    const { engine, emit } = createTestEngine()

    await engine.load(trackId)

    emit({ type: 'duration', duration: 120 })
    emit({ type: 'progress', position: 45 })

    expect(engine.getState()).toMatchObject({
      duration: 120,
      position: 45,
    })
  })

  it('limits seek position to valid boundaries', async () => {
    const { engine, adapter, emit } = createTestEngine()

    await engine.load(trackId)

    emit({ type: 'duration', duration: 120 })

    engine.seek(-10)

    expect(adapter.seek).toHaveBeenLastCalledWith(0)

    engine.seek(60)

    expect(adapter.seek).toHaveBeenLastCalledWith(60)

    engine.seek(150)

    expect(adapter.seek).toHaveBeenLastCalledWith(120)

    engine.seek(Number.NaN)

    expect(adapter.seek).toHaveBeenCalledTimes(3)
  })

  it('limits volume to the supported range', async () => {
    const { engine, adapter } = createTestEngine()

    engine.setVolume(0.5)

    await engine.load(trackId)

    expect(adapter.setVolume).toHaveBeenLastCalledWith(0.5)

    engine.setVolume(-1)

    expect(engine.getState().volume).toBe(0)
    expect(adapter.setVolume).toHaveBeenLastCalledWith(0)

    engine.setVolume(2)

    expect(engine.getState().volume).toBe(1)
    expect(adapter.setVolume).toHaveBeenLastCalledWith(1)

    engine.setVolume(Number.NaN)

    expect(engine.getState().volume).toBe(1)
  })

  it('handles track completion', async () => {
    const { engine, emit } = createTestEngine()

    await engine.load(trackId)

    emit({ type: 'ended' })

    expect(engine.getState().status).toBe('ended')
  })

  it('handles playback service errors', async () => {
    const { engine, playbackService } = createTestEngine()

    const error = new Error('Playback is not supported')

    playbackService.resolve.mockRejectedValueOnce(error)

    await expect(engine.load(trackId)).rejects.toBe(error)

    expect(engine.getState()).toMatchObject({
      status: 'error',
      error: error.message,
    })
  })

  it('handles adapter errors', async () => {
    const { engine, emit } = createTestEngine()

    await engine.load(trackId)

    emit({
      type: 'error',
      message: 'Widget playback failed',
    })

    expect(engine.getState()).toMatchObject({
      status: 'error',
      error: 'Widget playback failed',
    })
  })

  it('ignores outdated playback responses', async () => {
    const {
      engine,
      adapterFactory,
      playbackService,
    } = createTestEngine()

    let resolveFirst!: (value: PlaybackResolveResponse) => void

    const firstResponse = new Promise<PlaybackResolveResponse>(
      (resolve) => {
        resolveFirst = resolve
      },
    )

    const secondTrackId = 'sc:253730765'

    playbackService.resolve
      .mockReturnValueOnce(firstResponse)
      .mockResolvedValueOnce({
        ...response,
        trackId: secondTrackId,
      })

    const firstLoad = engine.load(trackId)

    await engine.load(secondTrackId)

    resolveFirst(response)

    await firstLoad

    expect(engine.getState()).toMatchObject({
      trackId: secondTrackId,
      status: 'ready',
    })

    expect(adapterFactory.create).toHaveBeenCalledOnce()
  })

  it('notifies subscribers and supports unsubscribe', async () => {
    const { engine, emit } = createTestEngine()

    const listener = vi.fn()

    const unsubscribe = engine.subscribe(listener)

    await engine.load(trackId)

    expect(listener).toHaveBeenCalled()

    unsubscribe()

    listener.mockClear()

    emit({ type: 'playing' })

    expect(listener).not.toHaveBeenCalled()
  })

  it('releases resources and resets playback state', async () => {
    const { engine, adapter, emit } = createTestEngine()

    await engine.load(trackId)

    engine.setVolume(0.4)

    engine.dispose()

    expect(adapter.dispose).toHaveBeenCalledOnce()

    emit({ type: 'playing' })

    expect(engine.getState()).toEqual({
      trackId: null,
      status: 'idle',
      position: 0,
      duration: 0,
      volume: 0.4,
      error: null,
    })
  })
  it('resets playback without removing subscribers', async () => {
    const { engine, adapter } = createTestEngine()

    const listener = vi.fn()

    engine.subscribe(listener)

    await engine.load(trackId)

    engine.setVolume(0.4)

    listener.mockClear()

    engine.reset()

    expect(adapter.dispose).toHaveBeenCalledOnce()

    expect(engine.getState()).toEqual({
      trackId: null,
      status: 'idle',
      position: 0,
      duration: 0,
      volume: 0.4,
      error: null,
    })

    expect(listener).toHaveBeenCalledWith(engine.getState())

    listener.mockClear()

    engine.setVolume(0.7)

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        volume: 0.7,
      }),
    )
  })

  it('ignores pending playback responses after reset', async () => {
    const {
      engine,
      playbackService,
      adapterFactory,
    } = createTestEngine()

    let resolvePlayback!: (value: PlaybackResolveResponse) => void

    const pendingResponse = new Promise<PlaybackResolveResponse>(
      (resolve) => {
        resolvePlayback = resolve
      },
    )

    playbackService.resolve.mockReturnValueOnce(pendingResponse)

    const loading = engine.load(trackId)

    engine.reset()

    resolvePlayback(response)

    await loading

    expect(adapterFactory.create).not.toHaveBeenCalled()

    expect(engine.getState()).toMatchObject({
      trackId: null,
      status: 'idle',
      error: null,
    })
  })

  it('releases the adapter and ignores late events after playback failure', async () => {
    const { engine, adapter, emit } = createTestEngine()

    await engine.load(trackId)
    const listener = adapter.subscribe.mock.calls[0]![0]

    emit({ type: 'error', message: 'Widget playback failed' })

    expect(adapter.dispose).toHaveBeenCalledOnce()
    listener({ type: 'playing' })
    listener({ type: 'progress', position: 42 })
    listener({ type: 'ended' })

    expect(engine.getState()).toMatchObject({
      status: 'error',
      error: 'Widget playback failed',
      position: 0,
    })
  })

  it('releases the adapter when play rejects', async () => {
    const { engine, adapter } = createTestEngine()
    const error = new Error('Playback failed')

    await engine.load(trackId)
    adapter.play.mockRejectedValueOnce(error)

    await expect(engine.play()).rejects.toBe(error)
    expect(adapter.dispose).toHaveBeenCalledOnce()
    expect(engine.getState()).toMatchObject({
      status: 'error',
      error: error.message,
    })
  })

  it('releases the adapter when loading rejects', async () => {
    const { engine, adapter } = createTestEngine()
    const error = new Error('Widget loading failed')

    adapter.load.mockRejectedValueOnce(error)

    await expect(engine.load(trackId)).rejects.toBe(error)
    expect(adapter.dispose).toHaveBeenCalledOnce()
    expect(engine.getState()).toMatchObject({
      status: 'error',
      error: error.message,
    })
  })

  it('ignores a pending adapter load after an adapter error', async () => {
    const { engine, adapter, emit } = createTestEngine()
    let finishLoad!: () => void

    adapter.load.mockReturnValueOnce(new Promise<void>((resolve) => {
      finishLoad = resolve
    }))

    const loading = engine.load(trackId)
    await Promise.resolve()
    expect(adapter.load).toHaveBeenCalledOnce()

    emit({ type: 'error', message: 'Widget playback failed' })
    finishLoad()
    await loading

    expect(adapter.dispose).toHaveBeenCalledOnce()
    expect(adapter.setVolume).not.toHaveBeenCalled()
    expect(engine.getState()).toMatchObject({
      status: 'error',
      error: 'Widget playback failed',
    })
  })

  it('plays another track after an adapter error', async () => {
    const { engine, adapter, emit, adapterFactory, playbackService } = createTestEngine()
    const next = createTestAdapter()
    const secondTrackId = 'sc:253730765'

    await engine.load(trackId)
    emit({ type: 'error', message: 'Widget playback failed' })

    adapterFactory.create.mockReturnValueOnce(next.adapter)
    playbackService.resolve.mockResolvedValueOnce({ ...response, trackId: secondTrackId })

    await engine.load(secondTrackId)
    await engine.play()
    next.emit({ type: 'playing' })
    emit({ type: 'error', message: 'Late error' })

    expect(adapter.dispose).toHaveBeenCalledOnce()
    expect(next.adapter.play).toHaveBeenCalledOnce()
    expect(engine.getState()).toMatchObject({
      trackId: secondTrackId,
      status: 'playing',
      error: null,
    })
  })

  it.each([
    [401, 'Authorization required. Please sign in again.'],
    [403, 'Access to this track is restricted.'],
    [404, 'This track is unavailable.'],
    [429, 'Too many requests. Please try again later.'],
  ])('publishes the classified HTTP %i error', async (statusCode, message) => {
    const { engine, playbackService, adapterFactory } = createTestEngine()
    const error = new HttpError(statusCode, 'HTTP_ERROR', 'Request failed')

    playbackService.resolve.mockRejectedValueOnce(error)

    await expect(engine.load(trackId)).rejects.toBe(error)
    expect(adapterFactory.create).not.toHaveBeenCalled()
    expect(engine.getState()).toMatchObject({
      status: 'error',
      error: message,
    })
  })
})