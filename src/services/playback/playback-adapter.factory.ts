//Фабрика создания адаптеров воспроизведения.

import { createSoundCloudWidgetAdapter } from './soundcloud/soundcloud-widget.adapter'

import type { IPlaybackAdapterFactory } from '../../interfaces/playback-adapter-factory.interface'

interface PlaybackAdapterFactoryDependencies {
  getSoundCloudHost: () => HTMLElement | null
}

export function createPlaybackAdapterFactory({
  getSoundCloudHost,
}: PlaybackAdapterFactoryDependencies): IPlaybackAdapterFactory {
  return {
    create(playback) {
      if (
        playback.type === 'embed' &&
        playback.source === 'soundcloud'
      ) {
        return createSoundCloudWidgetAdapter({
          getHost: getSoundCloudHost,
        })
      }

      throw new Error(
        `Unsupported playback adapter: ${playback.source}/${playback.type}`,
      )
    },
  }
}