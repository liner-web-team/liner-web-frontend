//Модульные тесты загрузчика SoundCloud Widget SDK.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  SoundCloudWidgetApi,
  SoundCloudWidgetFactory,
} from '../../../../src/types/soundcloud-widget'

const SDK_URL = 'https://w.soundcloud.com/player/api.js'

const soundCloudWindow = window as Window & {
  SC?: SoundCloudWidgetApi
}

const widgetApi: SoundCloudWidgetApi = {
  Widget: Object.assign(
    vi.fn<SoundCloudWidgetFactory>(),
    {
      Events: {
        READY: 'ready',
        PLAY: 'play',
        PAUSE: 'pause',
        FINISH: 'finish',
        PLAY_PROGRESS: 'playProgress',
        SEEK: 'seek',
        ERROR: 'error',
      },
    },
  ),
}

//Получение добавленного элемента SDK.
function getScript(): HTMLScriptElement {
  const script = document.querySelector<HTMLScriptElement>(
    `script[src="${SDK_URL}"]`,
  )

  if (!script) {
    throw new Error('SoundCloud SDK script not found')
  }

  return script
}

describe('SoundCloud Widget SDK Loader', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers()

    delete soundCloudWindow.SC
  })

  afterEach(() => {
    document
      .querySelectorAll(`script[src="${SDK_URL}"]`)
      .forEach((script) => script.remove())

    delete soundCloudWindow.SC

    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('returns an already available SDK', async () => {
    soundCloudWindow.SC = widgetApi

    const { loadSoundCloudWidgetApi } = await import(
      '../../../../src/services/playback/soundcloud/soundcloud-widget.loader'
    )

    await expect(loadSoundCloudWidgetApi()).resolves.toBe(widgetApi)

    expect(
      document.querySelector(`script[src="${SDK_URL}"]`),
    ).toBeNull()
  })

  it('loads the SDK dynamically', async () => {
    const { loadSoundCloudWidgetApi } = await import(
      '../../../../src/services/playback/soundcloud/soundcloud-widget.loader'
    )

    const loading = loadSoundCloudWidgetApi()

    const script = getScript()

    expect(script.async).toBe(true)
    expect(script.src).toBe(SDK_URL)

    soundCloudWindow.SC = widgetApi

    script.dispatchEvent(new Event('load'))

    await expect(loading).resolves.toBe(widgetApi)
  })

  it('shares the same promise between concurrent requests', async () => {
    const { loadSoundCloudWidgetApi } = await import(
      '../../../../src/services/playback/soundcloud/soundcloud-widget.loader'
    )

    const first = loadSoundCloudWidgetApi()
    const second = loadSoundCloudWidgetApi()

    expect(first).toBe(second)

    expect(
      document.querySelectorAll(`script[src="${SDK_URL}"]`),
    ).toHaveLength(1)

    soundCloudWindow.SC = widgetApi

    getScript().dispatchEvent(new Event('load'))

    await expect(first).resolves.toBe(widgetApi)
    await expect(second).resolves.toBe(widgetApi)
  })

  it('handles SDK network errors', async () => {
    const { loadSoundCloudWidgetApi } = await import(
      '../../../../src/services/playback/soundcloud/soundcloud-widget.loader'
    )

    const loading = loadSoundCloudWidgetApi()

    const assertion = expect(loading).rejects.toThrow(
      'Failed to load SoundCloud Widget SDK',
    )

    getScript().dispatchEvent(new Event('error'))

    await assertion

    expect(
      document.querySelector(`script[src="${SDK_URL}"]`),
    ).toBeNull()
  })

  it('rejects when the loaded script does not expose the API', async () => {
    const { loadSoundCloudWidgetApi } = await import(
      '../../../../src/services/playback/soundcloud/soundcloud-widget.loader'
    )

    const loading = loadSoundCloudWidgetApi()

    const assertion = expect(loading).rejects.toThrow(
      'SoundCloud Widget API is unavailable',
    )

    getScript().dispatchEvent(new Event('load'))

    await assertion
  })

  it('handles SDK loading timeout', async () => {
    const { loadSoundCloudWidgetApi } = await import(
      '../../../../src/services/playback/soundcloud/soundcloud-widget.loader'
    )

    const loading = loadSoundCloudWidgetApi()

    const assertion = expect(loading).rejects.toThrow(
      'SoundCloud Widget SDK loading timed out',
    )

    await vi.advanceTimersByTimeAsync(15_000)

    await assertion

    expect(
      document.querySelector(`script[src="${SDK_URL}"]`),
    ).toBeNull()
  })

  it('allows retrying after a failed SDK load', async () => {
    const { loadSoundCloudWidgetApi } = await import(
      '../../../../src/services/playback/soundcloud/soundcloud-widget.loader'
    )

    const first = loadSoundCloudWidgetApi()

    const assertion = expect(first).rejects.toThrow(
      'Failed to load SoundCloud Widget SDK',
    )

    getScript().dispatchEvent(new Event('error'))

    await assertion

    const second = loadSoundCloudWidgetApi()

    expect(second).not.toBe(first)

    soundCloudWindow.SC = widgetApi

    getScript().dispatchEvent(new Event('load'))

    await expect(second).resolves.toBe(widgetApi)
  })
})