//Модульные тесты адаптера воспроизведения SoundCloud Widget.

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  createSoundCloudWidgetAdapter,
} from '../../../../src/services/playback/soundcloud/soundcloud-widget.adapter'

import type {
  SoundCloudWidget,
  SoundCloudWidgetApi,
  SoundCloudWidgetFactory,
} from '../../../../src/types/soundcloud-widget'

import type {
  IPlaybackAdapter,
} from '../../../../src/interfaces/playback-adapter.interface'

import type {
  EmbedPlayback,
} from '../../../../src/types/playback-api'

const playback: EmbedPlayback = {
  type: 'embed',
  source: 'soundcloud',
  url: 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F2080701555&auto_play=false',
}

const events = {
  READY: 'ready',
  PLAY: 'play',
  PAUSE: 'pause',
  FINISH: 'finish',
  PLAY_PROGRESS: 'playProgress',
  SEEK: 'seek',
  ERROR: 'error',
}

const adapters: IPlaybackAdapter[] = []

//Подготовка тестового SoundCloud Widget.
function createTestWidget() {
  const handlers = new Map<string, (event: unknown) => void>()

  const widget = {
    bind: vi.fn<SoundCloudWidget['bind']>((event, listener) => {
      handlers.set(event, listener)
    }),

    unbind: vi.fn<SoundCloudWidget['unbind']>((event) => {
      handlers.delete(event)
    }),

    play: vi.fn<SoundCloudWidget['play']>(),

    pause: vi.fn<SoundCloudWidget['pause']>(),

    seekTo: vi.fn<SoundCloudWidget['seekTo']>(),

    setVolume: vi.fn<SoundCloudWidget['setVolume']>(),

    getDuration: vi.fn<SoundCloudWidget['getDuration']>(
      (callback) => callback(123533),
    ),

    getPosition: vi.fn<SoundCloudWidget['getPosition']>(),

    isPaused: vi.fn<SoundCloudWidget['isPaused']>(),
  }

  const api: SoundCloudWidgetApi = {
    Widget: Object.assign(
      vi.fn<SoundCloudWidgetFactory>().mockReturnValue(widget),
      { Events: events },
    ),
  }

  function emit(event: string, payload?: unknown): void {
    handlers.get(event)?.(payload)
  }

  return { widget, api, emit }
}

//Подготовка адаптера и контейнера проигрывателя.
function createTestAdapter() {
  const { widget, api, emit } = createTestWidget()

  const host = document.createElement('div')

  document.body.appendChild(host)

  const getHost = vi.fn<() => HTMLElement | null>()
    .mockReturnValue(host)

  const loadApi = vi.fn<() => Promise<SoundCloudWidgetApi>>()
    .mockResolvedValue(api)

  const adapter = createSoundCloudWidgetAdapter({
    getHost,
    loadApi,
  })

  adapters.push(adapter)

  const listener = vi.fn()

  adapter.subscribe(listener)

  //Имитация успешной загрузки проигрывателя.
  async function loadReady(): Promise<void> {
    const loading = adapter.load(playback)

    await Promise.resolve()

    emit(events.READY)

    await loading
  }

  return {
    adapter,
    widget,
    host,
    emit,
    listener,
    getHost,
    loadApi,
    loadReady,
  }
}

describe('SoundCloud Widget Adapter', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    adapters.forEach((adapter) => adapter.dispose())
    adapters.length = 0

    document.body.replaceChildren()

    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('creates an iframe and waits for widget readiness', async () => {
    const { host, listener, loadReady } = createTestAdapter()

    await loadReady()

    const iframe = host.querySelector('iframe')

    expect(iframe).not.toBeNull()
    expect(iframe?.src).toBe(playback.url)
    expect(iframe?.title).toBe('SoundCloud Player')

    expect(listener).toHaveBeenCalledWith({
      type: 'duration',
      duration: 123.533,
    })
  })

  it('plays and pauses using the widget API', async () => {
    const { adapter, widget, loadReady } = createTestAdapter()

    await loadReady()

    await adapter.play()

    expect(widget.play).toHaveBeenCalledOnce()

    adapter.pause()

    expect(widget.pause).toHaveBeenCalledOnce()
  })

  it('forwards playback lifecycle events', async () => {
    const { emit, listener, loadReady } = createTestAdapter()

    await loadReady()

    emit(events.PLAY)

    expect(listener).toHaveBeenCalledWith({
      type: 'playing',
    })

    emit(events.PAUSE)

    expect(listener).toHaveBeenCalledWith({
      type: 'paused',
    })

    emit(events.FINISH)

    expect(listener).toHaveBeenCalledWith({
      type: 'ended',
    })
  })

  it('converts playback progress and seek positions to seconds', async () => {
    const { emit, listener, loadReady } = createTestAdapter()

    await loadReady()

    emit(events.PLAY_PROGRESS, {
      currentPosition: 45000,
    })

    expect(listener).toHaveBeenCalledWith({
      type: 'progress',
      position: 45,
    })

    emit(events.SEEK, {
      currentPosition: 60000,
    })

    expect(listener).toHaveBeenCalledWith({
      type: 'seek',
      position: 60,
    })
  })

  it('ignores invalid progress events', async () => {
    const { emit, listener, loadReady } = createTestAdapter()

    await loadReady()

    listener.mockClear()

    emit(events.PLAY_PROGRESS, null)
    emit(events.PLAY_PROGRESS, {})
    emit(events.PLAY_PROGRESS, { currentPosition: -1 })
    emit(events.PLAY_PROGRESS, { currentPosition: NaN })
    emit(events.PLAY_PROGRESS, { currentPosition: '1000' })

    expect(listener).not.toHaveBeenCalled()
  })

  it('converts seek position to milliseconds', async () => {
    const { adapter, widget, loadReady } = createTestAdapter()

    await loadReady()

    adapter.seek(45)

    expect(widget.seekTo).toHaveBeenLastCalledWith(45000)

    adapter.seek(-10)

    expect(widget.seekTo).toHaveBeenLastCalledWith(0)
  })

  it('converts volume to the SoundCloud range', async () => {
    const { adapter, widget, loadReady } = createTestAdapter()

    await loadReady()

    adapter.setVolume(0.5)

    expect(widget.setVolume).toHaveBeenLastCalledWith(50)

    adapter.setVolume(-1)

    expect(widget.setVolume).toHaveBeenLastCalledWith(0)

    adapter.setVolume(2)

    expect(widget.setVolume).toHaveBeenLastCalledWith(100)
  })

  it('rejects invalid widget URLs', async () => {
    const { adapter, loadApi } = createTestAdapter()

    await expect(
      adapter.load({
        ...playback,
        url: 'https://example.com/player/',
      }),
    ).rejects.toThrow('Invalid SoundCloud Widget URL')

    expect(loadApi).not.toHaveBeenCalled()
  })

  it('rejects playback from unsupported sources', async () => {
    const { adapter, loadApi } = createTestAdapter()

    await expect(
      adapter.load({
        type: 'embed',
        source: 'youtube',
        url: 'https://www.youtube.com/embed/test',
      }),
    ).rejects.toThrow('Unsupported SoundCloud playback type')

    expect(loadApi).not.toHaveBeenCalled()
  })

  it('handles an unavailable widget container', async () => {
    const { adapter, getHost } = createTestAdapter()

    getHost.mockReturnValue(null)

    await expect(
      adapter.load(playback),
    ).rejects.toThrow(
      'SoundCloud Widget container is unavailable',
    )
  })

  it('handles SDK loading errors', async () => {
    const { adapter, loadApi, host } = createTestAdapter()

    loadApi.mockRejectedValueOnce(
      new Error('SDK loading failed'),
    )

    await expect(
      adapter.load(playback),
    ).rejects.toThrow('SDK loading failed')

    expect(host.querySelector('iframe')).toBeNull()
  })

  it('handles widget readiness timeout', async () => {
    const { adapter, host } = createTestAdapter()

    const loading = adapter.load(playback)

    const assertion = expect(loading).rejects.toThrow(
      'SoundCloud Widget loading timed out',
    )

    await Promise.resolve()

    await vi.advanceTimersByTimeAsync(15_000)

    await assertion

    expect(host.querySelector('iframe')).toBeNull()
  })

  it('handles widget errors before readiness', async () => {
    const { adapter, emit, host } = createTestAdapter()

    const loading = adapter.load(playback)

    const assertion = expect(loading).rejects.toThrow(
      'SoundCloud Widget playback failed',
    )

    await Promise.resolve()

    emit(events.ERROR)

    await assertion

    expect(host.querySelector('iframe')).toBeNull()
  })

  it('forwards playback errors after readiness', async () => {
    const { emit, listener, loadReady } = createTestAdapter()

    await loadReady()

    emit(events.ERROR)

    expect(listener).toHaveBeenCalledWith({
      type: 'error',
      message: 'SoundCloud Widget playback failed',
    })
  })

  it('cancels pending widget loading on disposal', async () => {
    const { adapter, host } = createTestAdapter()

    const loading = adapter.load(playback)

    const assertion = expect(loading).rejects.toThrow(
      'SoundCloud Widget loading cancelled',
    )

    await Promise.resolve()

    adapter.dispose()

    await assertion

    expect(host.querySelector('iframe')).toBeNull()
  })

  it('removes iframe and event subscriptions on disposal', async () => {
    const {
      adapter,
      widget,
      host,
      listener,
      emit,
      loadReady,
    } = createTestAdapter()

    await loadReady()

    listener.mockClear()

    adapter.dispose()

    expect(host.querySelector('iframe')).toBeNull()

    Object.values(events).forEach((event) => {
      expect(widget.unbind).toHaveBeenCalledWith(event)
    })

    emit(events.PLAY)

    expect(listener).not.toHaveBeenCalled()

    adapter.dispose()

    expect(widget.unbind).toHaveBeenCalledTimes(
      Object.values(events).length,
    )
  })
})