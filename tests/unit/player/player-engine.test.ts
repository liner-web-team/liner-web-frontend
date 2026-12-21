//Модульные тесты механизма управления воспроизведением.

import { describe, expect, it, vi } from 'vitest'

import { HttpError } from '../../../src/api/clients/http-error'
import { createPlayerEngine } from '../../../src/services/player/player-engine'

import type {
  IPlaybackAdapter,
  PlaybackAdapterEvent,
  PlaybackAdapterListener,
} from '../../../src/interfaces/playback-adapter.interface'

import type { PlaybackResolveResponse, RecordPlaybackEventRequest } from '../../../src/types/playback-api'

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
    recordEvent: vi.fn<(event: RecordPlaybackEventRequest) => Promise<void>>().mockResolvedValue(undefined),
    resolve: vi.fn<(id: string) => Promise<PlaybackResolveResponse>>()
      .mockResolvedValue(response),
  }

  const adapterFactory = {
    create: vi.fn().mockReturnValue(adapter),
  }

  //Управляем временем и идентификаторами без реальных задержек.
  let time = 0
  let nextId = 0
  const onPlaybackEvent = vi.fn<(event: RecordPlaybackEventRequest) => void>()

  function advanceTime(ms: number): void {
    time += ms
  }

  function progress(position: number, elapsedMs = 0): void {
    advanceTime(elapsedMs)
    emit({ type: 'progress', position })
  }

  const engine = createPlayerEngine({
    playbackService,
    adapterFactory,
    onPlaybackEvent,
    now: () => time,
    createId: () => `test-id-${++nextId}`,
  })

  return {
    engine,
    adapter,
    emit,
    playbackService,
    adapterFactory,
    onPlaybackEvent,
    advanceTime,
    progress,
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

//Проверки взаимодействия Player Engine и Playback Event Tracker.
describe('Player Engine playback events', () => {
  const secondTrackId = 'sc:253730765'

  it('does not record a track that was loaded but never started', async () => {
    const { engine, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    await engine.play()
    progress(0)
    progress(10, 10_000)
    engine.reset()

    expect(onPlaybackEvent).not.toHaveBeenCalled()
  })

  it('does not record an incomplete listen shorter than three seconds', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(2, 2_000)
    engine.reset()

    expect(onPlaybackEvent).not.toHaveBeenCalled()
  })

  it('records actual playback time and the supplied metadata exactly once', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()
    const trackSnapshot = {
      id: trackId,
      title: 'Test track',
      artists: [{ name: 'Test artist' }],
      durationMs: 120_000,
    }
    const context = { type: 'search' }

    await engine.load(trackId, { trackSnapshot, trackDurationMs: 120_000, context })
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)
    progress(6, 2_000)

    expect(onPlaybackEvent).not.toHaveBeenCalled()

    engine.reset()
    engine.reset()
    engine.dispose()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith({
      playbackSessionId: 'test-id-1',
      listeningSessionId: 'test-id-2',
      trackId,
      trackSnapshot,
      trackDurationMs: 120_000,
      playedDurationMs: 6_000,
      completionRate: 0.05,
      completed: false,
      skipped: true,
      loopCount: 0,
      hasSeekBackward: false,
      context,
    })
  })

  it('excludes paused time and preserves a session after a short pause', async () => {
    const { engine, emit, progress, advanceTime, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)

    emit({ type: 'paused' })
    progress(4, 60_000)
    advanceTime(10_000)
    expect(onPlaybackEvent).not.toHaveBeenCalled()

    emit({ type: 'playing' })
    progress(4)
    progress(7, 3_000)
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ playedDurationMs: 7_000, loopCount: 0 }),
    )
  })

  it('does not count stalls, duplicate progress, or unrealistic position jumps', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)
    progress(4, 20_000)
    progress(4)
    progress(80, 100)
    progress(84, 4_000)
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ playedDurationMs: 8_000 }),
    )
  })

  it('limits credited playback time to the elapsed time', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(3.5, 3_000)
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ playedDurationMs: 3_000 }),
    )
  })

  it('excludes a forward seek and progress before seek confirmation', async () => {
    const { engine, emit, progress, adapter, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'duration', duration: 120 })
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)

    engine.seek(80)
    expect(adapter.seek).toHaveBeenCalledWith(80)
    progress(60, 100)
    emit({ type: 'seek', position: 80 })
    progress(80)
    progress(83, 3_000)
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        playedDurationMs: 7_000,
        hasSeekBackward: false,
      }),
    )
  })

  it.each(['engine', 'widget'])('records a backward seek from the %s without counting the jump', async (source) => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(8, 8_000)

    if (source === 'engine') {
      engine.seek(2)
    }
    emit({ type: 'seek', position: 2 })
    progress(2)
    progress(5, 3_000)
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        playedDurationMs: 11_000,
        hasSeekBackward: true,
        loopCount: 0,
      }),
    )
  })

  it('uses the duration reported by the active adapter', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId, { trackDurationMs: 100_000 })
    emit({ type: 'duration', duration: 120 })
    emit({ type: 'playing' })
    progress(0)
    progress(30, 30_000)
    emit({ type: 'duration', duration: 60 })
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        trackDurationMs: 60_000,
        playedDurationMs: 30_000,
        completionRate: 0.5,
        skipped: false,
      }),
    )
  })

  it('does not restart statistics on a duplicate playing notification', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)
    emit({ type: 'playing' })
    progress(7, 3_000)
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ playedDurationMs: 7_000, loopCount: 0 }),
    )
  })

  it('records natural completion when the session is finalized', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'duration', duration: 10 })
    emit({ type: 'playing' })
    progress(0)
    progress(10, 10_000)
    emit({ type: 'ended' })
    emit({ type: 'ended' })
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        playedDurationMs: 10_000,
        completionRate: 1,
        completed: true,
        skipped: false,
        loopCount: 0,
      }),
    )
  })

  it('counts an immediate repeat within the same playback session', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'duration', duration: 10 })
    emit({ type: 'playing' })
    progress(0)
    progress(10, 10_000)
    emit({ type: 'ended' })

    engine.seek(0)
    emit({ type: 'seek', position: 0 })
    emit({ type: 'playing' })
    progress(0)
    progress(10, 10_000)
    emit({ type: 'ended' })
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        playedDurationMs: 20_000,
        completionRate: 1,
        completed: true,
        skipped: false,
        loopCount: 1,
        hasSeekBackward: false,
      }),
    )
  })

  it('finalizes the old track on switch and ignores its late events', async () => {
    const { engine, adapter, emit, progress, advanceTime, playbackService, adapterFactory, onPlaybackEvent } = createTestEngine()
    const next = createTestAdapter()

    await engine.load(trackId)
    const oldListener = adapter.subscribe.mock.calls[0]![0]
    emit({ type: 'playing' })
    progress(0)
    progress(5, 5_000)

    adapterFactory.create.mockReturnValueOnce(next.adapter)
    playbackService.resolve.mockResolvedValueOnce({ ...response, trackId: secondTrackId })
    await engine.load(secondTrackId)

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ trackId, playedDurationMs: 5_000 }),
    )

    next.emit({ type: 'playing' })
    next.emit({ type: 'progress', position: 0 })
    advanceTime(4_000)
    next.emit({ type: 'progress', position: 4 })
    oldListener({ type: 'seek', position: 0 })
    oldListener({ type: 'progress', position: 100 })
    oldListener({ type: 'ended' })
    oldListener({ type: 'error', message: 'Late error' })

    expect(engine.getState()).toMatchObject({
      trackId: secondTrackId,
      status: 'playing',
      position: 4,
    })

    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledTimes(2)
    const first = onPlaybackEvent.mock.calls[0]![0]
    const second = onPlaybackEvent.mock.calls[1]![0]

    expect(second).toMatchObject({
      trackId: secondTrackId,
      playedDurationMs: 4_000,
      listeningSessionId: first.listeningSessionId,
      completed: false,
      hasSeekBackward: false,
    })
    expect(second.playbackSessionId).not.toBe(first.playbackSessionId)
  })

  it('starts a new listening session after a long pause', async () => {
    const { engine, emit, progress, advanceTime, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)
    emit({ type: 'paused' })

    advanceTime(30 * 60 * 1000)
    emit({ type: 'playing' })
    progress(4)
    progress(8, 4_000)
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledTimes(2)
    const first = onPlaybackEvent.mock.calls[0]![0]
    const second = onPlaybackEvent.mock.calls[1]![0]

    expect(first.playedDurationMs).toBe(4_000)
    expect(second.playedDurationMs).toBe(4_000)
    expect(second.playbackSessionId).not.toBe(first.playbackSessionId)
    expect(second.listeningSessionId).not.toBe(first.listeningSessionId)
  })

  it('isolates listening sessions across player resets', async () => {
    const { engine, adapterFactory, emit, progress, advanceTime, onPlaybackEvent } = createTestEngine()
    const next = createTestAdapter()

    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)
    engine.reset()

    adapterFactory.create.mockReturnValueOnce(next.adapter)
    await engine.load(trackId)
    next.emit({ type: 'playing' })
    next.emit({ type: 'progress', position: 0 })
    advanceTime(4_000)
    next.emit({ type: 'progress', position: 4 })
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledTimes(2)
    const first = onPlaybackEvent.mock.calls[0]![0]
    const second = onPlaybackEvent.mock.calls[1]![0]

    expect(second.playbackSessionId).not.toBe(first.playbackSessionId)
    expect(second.listeningSessionId).not.toBe(first.listeningSessionId)
    expect(second.playedDurationMs).toBe(4_000)
  })

  it('finalizes measured playback once after an adapter error', async () => {
    const { engine, adapter, emit, progress, onPlaybackEvent } = createTestEngine()

    await engine.load(trackId)
    const listener = adapter.subscribe.mock.calls[0]![0]
    emit({ type: 'playing' })
    progress(0)
    progress(5, 5_000)
    emit({ type: 'error', message: 'Widget playback failed' })

    listener({ type: 'ended' })
    engine.reset()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        trackId,
        playedDurationMs: 5_000,
        completed: false,
        skipped: true,
      }),
    )
    expect(adapter.dispose).toHaveBeenCalledOnce()
  })

  it('does not interrupt the next track if the statistics callback throws', async () => {
    const { engine, emit, progress, playbackService, adapterFactory, onPlaybackEvent } = createTestEngine()
    const next = createTestAdapter()

    onPlaybackEvent.mockImplementationOnce(() => {
      throw new Error('Statistics delivery failed')
    })

    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)

    adapterFactory.create.mockReturnValueOnce(next.adapter)
    playbackService.resolve.mockResolvedValueOnce({ ...response, trackId: secondTrackId })

    await engine.load(secondTrackId)
    await engine.play()
    next.emit({ type: 'playing' })

    expect(onPlaybackEvent).toHaveBeenCalledOnce()
    expect(next.adapter.play).toHaveBeenCalledOnce()
    expect(engine.getState()).toMatchObject({
      trackId: secondTrackId,
      status: 'playing',
      error: null,
    })
  })
})

describe('Player Engine final track', () => {
  it('finalizes an ended track without resetting playback state', async () => {
    const { engine, adapter, emit, progress, onPlaybackEvent } = createTestEngine()
    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(5, 5_000)
    emit({ type: 'ended' })
    const endedState = engine.getState()

    engine.finishPlaybackSession()

    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ trackId, playedDurationMs: 5_000, completed: true, skipped: false, loopCount: 0 }),
    )
    expect(engine.getState()).toEqual(endedState)
    expect(adapter.dispose).not.toHaveBeenCalled()
  })

  it('does not duplicate a finalized event on repeated calls or reset', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()
    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(5, 5_000)
    emit({ type: 'ended' })
    engine.finishPlaybackSession()
    engine.finishPlaybackSession()
    engine.reset()
    expect(onPlaybackEvent).toHaveBeenCalledOnce()
  })

  it('starts a new playback session when a finalized track is replayed', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()
    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(5, 5_000)
    emit({ type: 'ended' })
    engine.finishPlaybackSession()

    await engine.play()
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)
    emit({ type: 'ended' })
    engine.finishPlaybackSession()

    expect(onPlaybackEvent).toHaveBeenCalledTimes(2)
    const first = onPlaybackEvent.mock.calls[0]![0]
    const second = onPlaybackEvent.mock.calls[1]![0]
    expect(second.playbackSessionId).not.toBe(first.playbackSessionId)
    expect(second).toMatchObject({ playedDurationMs: 4_000, completed: true, loopCount: 0 })
  })

  it('does not finalize an active track prematurely', async () => {
    const { engine, emit, progress, onPlaybackEvent } = createTestEngine()
    await engine.load(trackId)
    emit({ type: 'playing' })
    progress(0)
    progress(4, 4_000)
    engine.finishPlaybackSession()
    expect(onPlaybackEvent).not.toHaveBeenCalled()
    progress(8, 4_000)
    emit({ type: 'ended' })
    engine.finishPlaybackSession()
    expect(onPlaybackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ playedDurationMs: 8_000, completed: true }),
    )
  })
})
