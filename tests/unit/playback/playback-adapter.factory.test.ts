//Модульные тесты фабрики адаптеров воспроизведения.

import { describe, expect, it, vi } from 'vitest'

import {
  createPlaybackAdapterFactory,
} from '../../../src/services/playback/playback-adapter.factory'

import {
  createSoundCloudWidgetAdapter,
} from '../../../src/services/playback/soundcloud/soundcloud-widget.adapter'

vi.mock(
  '../../../src/services/playback/soundcloud/soundcloud-widget.adapter',
)

describe('Playback Adapter Factory', () => {
  it('creates a SoundCloud Widget adapter', () => {
    const getSoundCloudHost = vi.fn(() => null)

    const factory = createPlaybackAdapterFactory({
      getSoundCloudHost,
    })

    const adapter = {
      load: vi.fn(),
      play: vi.fn(),
      pause: vi.fn(),
      seek: vi.fn(),
      setVolume: vi.fn(),
      subscribe: vi.fn(),
      dispose: vi.fn(),
    }

    vi.mocked(createSoundCloudWidgetAdapter)
      .mockReturnValueOnce(adapter)

    const result = factory.create({
      type: 'embed',
      source: 'soundcloud',
      url: 'https://w.soundcloud.com/player/',
    })

    expect(createSoundCloudWidgetAdapter)
      .toHaveBeenCalledWith({
        getHost: getSoundCloudHost,
      })

    expect(result).toBe(adapter)
  })

  it('rejects unsupported YouTube embed playback', () => {
    const factory = createPlaybackAdapterFactory({
      getSoundCloudHost: () => null,
    })

    expect(() => factory.create({
      type: 'embed',
      source: 'youtube',
      url: 'https://www.youtube.com/embed/test',
    })).toThrow(
      'Unsupported playback adapter: youtube/embed',
    )
  })

  it('rejects unsupported direct audio playback', () => {
    const factory = createPlaybackAdapterFactory({
      getSoundCloudHost: () => null,
    })

    expect(() => factory.create({
      type: 'audio',
      source: 'r2',
      url: 'https://example.com/audio.mp3',
      protocol: 'progressive',
    })).toThrow(
      'Unsupported playback adapter: r2/audio',
    )
  })
})