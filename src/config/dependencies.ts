// Регистрация зависимостей Liner Web Frontend.

import type { IAuthService } from '../interfaces/auth-service.interface'
import type { ICatalogService } from '../interfaces/catalog-service.interface'
import type { IPlaybackService, IPlaybackHistoryService } from '../interfaces/playback-service.interface'
import type { IPlaybackAdapterFactory } from '../interfaces/playback-adapter-factory.interface'
import type { IPlayerEngine } from '../interfaces/player-engine.interface'
import type { RecordPlaybackEventRequest } from '../types/playback-api'

import type {
  SoundCloudWidgetHost,
} from '../services/playback/soundcloud/soundcloud-widget.host'

import { normalizeHttpError } from '../api/clients/http-error'

import { authService } from '../services/auth/auth.service'
import { catalogService } from '../services/catalog/catalog.service'
import { playbackService } from '../services/playback/playback.service'
import { playbackHistoryService } from '../services/playback/playback-history.service'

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

//Механизм обновления и идентификатор поколения сессии.
let playbackSessionProvider: {
  getRevision: () => number
  refresh: () => Promise<boolean>
} | null = null

//Регистрирует механизм безопасного обновления сессии для статистики.
export function setPlaybackSessionProvider(
  provider: NonNullable<typeof playbackSessionProvider>,
): void {
  playbackSessionProvider = provider
}

//Отправляет событие и допускает один повтор в пределах исходной сессии.
async function recordPlaybackEvent(
  event: RecordPlaybackEventRequest,
  accessToken: string,
): Promise<void> {
  const provider = playbackSessionProvider
  const revision = provider?.getRevision()

  try {
    await playbackService.recordEvent(event, accessToken)
  } catch (error) {
    if (normalizeHttpError(error).statusCode !== 401 || !provider ||
      provider !== playbackSessionProvider || provider.getRevision() !== revision) {
      return
    }

    const currentToken = playbackAccessTokenProvider()
    if (!currentToken) return

    if (currentToken === accessToken && !(await provider.refresh())) return

    if (provider !== playbackSessionProvider || provider.getRevision() !== revision) return

    const newToken = playbackAccessTokenProvider()
    if (!newToken || newToken === accessToken) return

    await playbackService.recordEvent(event, newToken)
  }
}
//Незавершённые события воспроизведения по поколениям сессии.
const pendingPlaybackEvents = new Map<
  Promise<void>,
  number | undefined
>()

//Отправляет статистику без блокировки воспроизведения.
function sendPlaybackEvent(
  event: RecordPlaybackEventRequest,
): void {
  const accessToken = playbackAccessTokenProvider()

  if (!accessToken) return

  const revision = playbackSessionProvider?.getRevision()

  const operation = recordPlaybackEvent(
    event,
    accessToken,
  ).catch(() => {
    //Ошибка отправки статистики не прерывает воспроизведение.
  })

  pendingPlaybackEvents.set(operation, revision)

  void operation.then(() => {
    pendingPlaybackEvents.delete(operation)
  })
}

//Ожидает завершения отправки статистики текущей сессии.
export async function waitForPlaybackEvents(
  revision: number,
): Promise<void> {
  for (; ;) {
    const operations = [...pendingPlaybackEvents.entries()]
      .filter(([, eventRevision]) => eventRevision === revision)
      .map(([operation]) => operation)

    if (operations.length === 0) {
      return
    }

    await Promise.all(operations)
  }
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
  playbackHistoryService: IPlaybackHistoryService
  soundCloudWidgetHost: SoundCloudWidgetHost
  playbackAdapterFactory: IPlaybackAdapterFactory
  playerEngine: IPlayerEngine
} = {
  authService,
  catalogService,
  playbackService,
  playbackHistoryService,
  soundCloudWidgetHost,
  playbackAdapterFactory,
  playerEngine,
}