// Регистрация зависимостей Liner Web Frontend.

import type { IAuthService } from '../interfaces/auth-service.interface'
import type { ICatalogService } from '../interfaces/catalog-service.interface'
import type { IPlaybackService } from '../interfaces/playback-service.interface'
import type { IPlaybackAdapterFactory } from '../interfaces/playback-adapter-factory.interface'
import type { IPlayerEngine } from '../interfaces/player-engine.interface'
import type { RecordPlaybackEventRequest } from '../types/playback-api'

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

// Источник токена текущей сессии сбора статистики.
let playbackAccessTokenProvider: () => string | null = () => null

// Регистрирует источник токена для отправки статистики.
export function setPlaybackAccessTokenProvider(
  provider: () => string | null,
): void {
  playbackAccessTokenProvider = provider
}

// Отправляет событие с явно указанным токеном авторизации.
function sendPlaybackEvent(
  event: RecordPlaybackEventRequest,
): void {
  const accessToken = playbackAccessTokenProvider()

  if (!accessToken) {
    return
  }

  void playbackService.recordEvent(event, accessToken).catch(() => {
    // Ошибка отправки статистики не прерывает воспроизведение.
  })
}

// Создание контейнера SoundCloud Widget.
const soundCloudWidgetHost = createSoundCloudWidgetHost()

// Создание фабрики адаптеров воспроизведения.
const playbackAdapterFactory = createPlaybackAdapterFactory({
  getSoundCloudHost: soundCloudWidgetHost.getHost,
})

// Создание глобального механизма воспроизведения.
const playerEngine = createPlayerEngine({
  playbackService,
  adapterFactory: playbackAdapterFactory,
  onPlaybackEvent: sendPlaybackEvent,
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