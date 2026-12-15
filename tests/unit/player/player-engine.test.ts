//Модульные тесты механизма управления воспроизведением.

import { describe, expect, it, vi } from 'vitest'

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
})