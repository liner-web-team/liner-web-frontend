//Регистрация зависимостей Liner Web Frontend.

import type { IAuthService } from '../interfaces/auth-service.interface'
import type { ICatalogService } from '../interfaces/catalog-service.interface'
import type { IPlaybackService } from '../interfaces/playback-service.interface'
import type { IPlaybackAdapterFactory } from '../interfaces/playback-adapter-factory.interface'
import type { IPlayerEngine } from '../interfaces/player-engine.interface'

import type {
  SoundCloudWidgetHost,
} from '../services/playback/soundcloud/soundcloud-widget.host'

import { authService } from '../services/auth/auth.service'
import { catalogService } from '../services/catalog/catalog.service'
import { playbackService } from '../services/playback/playback.service'

import {
  createSoundCloudWidgetHost,
} from '../services/playback/soundcloud/soundcloud-widget.host'

import {
  createPlaybackAdapterFactory,
} from '../services/playback/playback-adapter.factory'

import {
  createPlayerEngine,
} from '../services/player/player-engine'

//Создание контейнера SoundCloud Widget.
const soundCloudWidgetHost = createSoundCloudWidgetHost()

//Создание фабрики адаптеров воспроизведения.
const playbackAdapterFactory = createPlaybackAdapterFactory({
  getSoundCloudHost: soundCloudWidgetHost.getHost,
})

//Создание глобального механизма воспроизведения.
const playerEngine = createPlayerEngine({
  playbackService,
  adapterFactory: playbackAdapterFactory,
})

export const dependencies: {
  authService: IAuthService
  catalogService: ICatalogService
  playbackService: IPlaybackService
  soundCloudWidgetHost: SoundCloudWidgetHost
  playbackAdapterFactory: IPlaybackAdapterFactory
  playerEngine: IPlayerEngine
} = {
  authService,
  catalogService,
  playbackService,
  soundCloudWidgetHost,
  playbackAdapterFactory,
  playerEngine,
}