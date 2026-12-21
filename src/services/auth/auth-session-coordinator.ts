//Координатор авторизации между вкладками LINER Web.

import type { AuthSession } from '../../types/auth'

const LOCK_NAME = 'liner.auth.cookie'
const CHANNEL_NAME = 'liner.auth.session'
const STORAGE_KEY = 'liner.auth.session-marker'

//Идентификатор браузерной сессии и номер её обновления.
export interface AuthSessionMarker {
  id: string
  version: number
}

//Сообщения обмена состоянием авторизации между вкладками.
export type AuthSessionMessage =
  | {
      type: 'session'
      marker: AuthSessionMarker
      userId: string
      session: AuthSession
    }
  | {
      type: 'request'
      marker: AuthSessionMarker
    }

//Проверяет структуру объекта.
function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
}

//Проверяет корректность маркера сессии.
function isSessionMarker(
  value: unknown,
): value is AuthSessionMarker {
  return isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.version === 'number' &&
    Number.isSafeInteger(value.version) &&
    value.version >= 0
}

//Проверяет принадлежность маркеров одной версии сессии.
export function isSameSessionMarker(
  first: AuthSessionMarker | null,
  second: AuthSessionMarker | null,
): boolean {
  return first !== null &&
    second !== null &&
    first.id === second.id &&
    first.version === second.version
}

//Проверяет структуру сообщения другой вкладки.
function isSessionMessage(
  value: unknown,
): value is AuthSessionMessage {
  if (
    !isRecord(value) ||
    !isSessionMarker(value.marker)
  ) {
    return false
  }

  if (value.type === 'request') {
    return true
  }

  return value.type === 'session' &&
    typeof value.userId === 'string' &&
    value.userId.length > 0 &&
    isRecord(value.session) &&
    typeof value.session.accessToken === 'string' &&
    value.session.accessToken.length > 0 &&
    typeof value.session.accessTokenExpiresAt === 'string' &&
    Number.isFinite(
      Date.parse(value.session.accessTokenExpiresAt),
    )
}

//Создаёт координатор браузерной сессии.
export function createAuthSessionCoordinator() {
  let channel: BroadcastChannel | null = null

  //Не открывает канал, если безопасная координация недоступна.
  function getChannel(): BroadcastChannel {
    if (
      !globalThis.navigator?.locks ||
      typeof BroadcastChannel === 'undefined'
    ) {
      throw new Error('Secure session coordination is unavailable')
    }

    if (!channel) {
      channel = new BroadcastChannel(CHANNEL_NAME)
    }

    return channel
  }

  //Получает актуальный маркер общей браузерной сессии.
  function getMarker(): AuthSessionMarker | null {
    const raw = localStorage.getItem(STORAGE_KEY)

    if (raw === null) {
      return null
    }

    const marker: unknown = JSON.parse(raw)

    if (!isSessionMarker(marker)) {
      throw new Error('Invalid auth session marker')
    }

    return marker
  }

  //Сохраняет маркер без сохранения токенов.
  function setMarker(
    marker: AuthSessionMarker | null,
  ): void {
    if (marker === null) {
      localStorage.removeItem(STORAGE_KEY)
      return
    }

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(marker),
    )
  }

  //Выполняет операцию под эксклюзивной блокировкой.
  async function runExclusive<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    if (
      !globalThis.navigator?.locks ||
      typeof BroadcastChannel === 'undefined'
    ) {
      throw new Error(
        'Secure session coordination is unavailable',
      )
    }

    return navigator.locks.request(
      LOCK_NAME,
      { mode: 'exclusive' },
      async () => {
        getChannel()
        getMarker()

        return operation()
      },
    )
  }

  //Отправляет сообщение только для актуальной версии сессии.
  function publish(message: AuthSessionMessage): void {
    if (!isSameSessionMarker(getMarker(), message.marker)) {
      return
    }

    getChannel().postMessage(message)
  }

  //Подписывается на сообщения и изменения общей сессии.
  function subscribe(
    onMessage: (message: AuthSessionMessage) => void,
    onMarkerChange: (marker: AuthSessionMarker | null) => void,
  ): () => void {
    const activeChannel = getChannel()

    function handleMessage(
      event: MessageEvent<unknown>,
    ): void {
      if (
        isSessionMessage(event.data) &&
        isSameSessionMarker(
          getMarker(),
          event.data.marker,
        )
      ) {
        onMessage(event.data)
      }
    }

    function handleStorage(event: StorageEvent): void {
      if (
        event.storageArea === localStorage &&
        (event.key === STORAGE_KEY || event.key === null)
      ) {
        onMarkerChange(getMarker())
      }
    }

    activeChannel.addEventListener('message', handleMessage)
    window.addEventListener('storage', handleStorage)

    return () => {
      activeChannel.removeEventListener('message', handleMessage)
      window.removeEventListener('storage', handleStorage)
    }
  }

  //Освобождает ресурсы координатора.
  function dispose(): void {
    channel?.close()
    channel = null
  }

  return {
    getMarker,
    setMarker,
    runExclusive,
    publish,
    subscribe,
    dispose,
  }
}

export type AuthSessionCoordinator =
  ReturnType<typeof createAuthSessionCoordinator>
