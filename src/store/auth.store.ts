//Хранилище авторизации Liner Web Frontend.
//Координирует обновление и завершение сессии между вкладками.

import { create } from 'zustand'

import {
  dependencies,
  setPlaybackAccessTokenProvider,
  setPlaybackSessionProvider,
  waitForPlaybackEvents,
} from '../config/dependencies'

import type { IAuthService } from '../interfaces/auth-service.interface'
import { setAccessTokenProvider, setSessionRefreshProvider } from '../api/clients/http-client'

import {
  createAuthSessionCoordinator,
  isSameSessionMarker,
} from '../services/auth/auth-session-coordinator'

import type {
  AuthSessionCoordinator,
  AuthSessionMarker,
  AuthSessionMessage,
} from '../services/auth/auth-session-coordinator'

import type {
  AuthUser,
  AuthSession,
  AuthResult,
  SignInPayload,
  SignUpPayload,
} from '../types/auth'

const PEER_RESPONSE_TIMEOUT_MS = 500

type AuthStatus = 'idle' | 'loading' | 'success' | 'error'

type AuthState = {
  user: AuthUser | null
  session: AuthSession | null
  status: AuthStatus
  message: string | null
  setUser: (user: AuthUser | null) => void
  clearFeedback: () => void
  signIn: (payload: SignInPayload) => Promise<boolean>
  signUp: (payload: SignUpPayload) => Promise<boolean>
  sessionRevision: number
  refreshSession: () => Promise<boolean>
  isRestoringSession: boolean
  restoreSession: () => Promise<boolean>
  isSigningOut: boolean
  signOutError: string | null
  clearLocalSession: () => void
  signOut: () => Promise<boolean>
  getAccessToken: () => string | null
}

//Фабрика Zustand Store с внедрением сервиса и координатора авторизации.
export function createAuthStore(
  authService: IAuthService,
  resetPlayback: () => void = () => {},
  drainPlaybackEvents: (revision: number) => Promise<void> = async () => undefined,
  coordinator?: AuthSessionCoordinator,
) {
  let pendingRefresh: Promise<boolean> | null = null
  let pendingRestore: Promise<boolean> | null = null
  let restoreCancelled = false
  let restoringMarkerId: string | null = null
  let pendingLogout: Promise<boolean> | null = null
  let authenticationInProgress = false
  let refreshBlocked = false
  let revision = 0

  let sessionMarker: AuthSessionMarker | null = null
  let ignoredSessionId: string | null = null
  let coordinationReady = !coordinator

  //Выполняет операцию под общей блокировкой браузерной сессии.
  function runExclusive<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    if (!coordinator) return operation()

    if (!coordinationReady) {
      return Promise.reject(new Error('Secure session coordination is unavailable'))
    }

    return coordinator.runExclusive(operation)
  }

  //Проверяет принадлежность локальной сессии общей браузерной сессии.
  function belongsToSharedSession(): boolean {
    if (!coordinator) return true

    const sharedMarker = coordinator.getMarker()

    return sessionMarker !== null &&
      sharedMarker !== null &&
      sharedMarker.version > 0 &&
      sessionMarker.id === sharedMarker.id
  }

  //Проверяет актуальность версии локальной сессии.
  function hasCurrentSessionVersion(): boolean {
    if (!coordinator) return true

    return isSameSessionMarker(sessionMarker, coordinator.getMarker())
  }

  //Отменяет применение результата предыдущего обновления сессии.
  function invalidateRefresh(): void {
    revision++
    pendingRefresh = null
  }

  //Отсоединяет локальное поколение и запрещает его повторное принятие.
  function detachSession(): void {
    ignoredSessionId = sessionMarker?.id ?? ignoredSessionId
    sessionMarker = null
  }

  //Уведомляет вкладки без прерывания успешной серверной операции.
  function publish(message: AuthSessionMessage): void {
    try {
      coordinator?.publish(message)
    } catch {
      //Пропущенное сообщение можно восстановить запросом к другой вкладке.
    }
  }

  //Сбрасывает состояние вкладки без отмены ожидания новой общей сессии.
  function clearSessionState(): void {
    invalidateRefresh()
    resetPlayback()
    detachSession()

    store.setState({
      user: null,
      sessionRevision: revision,
      session: null,
      status: 'idle',
      message: null,
      isSigningOut: false,
      signOutError: null,
    })
  }

  const store = create<AuthState>((set, get) => {
    //Выполняет вход или регистрацию под общей блокировкой.
    async function authenticate(
      request: () => Promise<AuthResult>,
      successMessage: string,
      errorMessage: string,
    ): Promise<boolean> {
      if (pendingLogout || pendingRestore || authenticationInProgress) return false

      authenticationInProgress = true
      set({ status: 'loading', message: null })

      try {
        return await runExclusive(async () => {
          const previousMarker = coordinator?.getMarker() ?? null
          const reservedMarker = coordinator
            ? { id: crypto.randomUUID(), version: 0 }
            : null

          //Резервирует поколение до изменения общей Cookie.
          if (reservedMarker) coordinator?.setMarker(reservedMarker)

          try {
            const result = await request()

            if (!result.ok) {
              if (coordinator) {
                const code = result.statusCode

                if (typeof code === 'number' && code >= 400 && code < 500) {
                  coordinator.setMarker(previousMarker)

                  //Предыдущая вкладка могла сменить аккаунт до получения блокировки.
                  if (sessionMarker && !belongsToSharedSession()) {
                    get().clearLocalSession()
                  }
                } else {
                  //Неопределённый ответ не подтверждает сохранность прежней Cookie.
                  coordinator.setMarker(null)
                  get().clearLocalSession()
                }
              }

              set({ status: 'error', message: result.message })
              return false
            }

            if (coordinator && !result.session) {
              throw new Error('Authentication session is missing')
            }

            const marker = reservedMarker
              ? { ...reservedMarker, version: 1 }
              : null

            coordinator?.setMarker(marker)

            invalidateRefresh()
            resetPlayback()
            detachSession()
            sessionMarker = marker

            set({
              sessionRevision: revision,
              user: result.user,
              session: result.session ?? null,
              status: 'success',
              message: successMessage,
              signOutError: null,
            })

            if (coordinator && marker && result.session) {
              publish({
                type: 'session',
                marker,
                userId: result.user.id,
                session: result.session,
              })
            }

            return true
          } catch (error) {
            if (coordinator) {
              try {
                coordinator.setMarker(null)
              } finally {
                get().clearLocalSession()
              }
            }
            throw error
          }
        })
      } catch {
        set({ status: 'error', message: errorMessage })
        return false
      } finally {
        authenticationInProgress = false
      }
    }

    return {
      user: null,
      sessionRevision: 0,
      session: null,
      status: 'idle',
      message: null,
      isSigningOut: false,
      signOutError: null,
      isRestoringSession: false,

      //Обновляет локального пользователя после завершения предыдущей сессии.
      setUser: (user) => {
        if (pendingLogout || pendingRestore) return

        invalidateRefresh()
        resetPlayback()
        detachSession()
        set({ user, session: null, sessionRevision: revision, signOutError: null })
      },

      //Очищает сообщения авторизации.
      clearFeedback: () => set({ status: 'idle', message: null }),

      //Выполняет вход пользователя.
      signIn: (payload) =>
        authenticate(
          () => authService.signIn(payload),
          'Signed in successfully.',
          'Unable to sign in. Please try again.',
        ),

      //Регистрирует пользователя и выполняет вход.
      signUp: (payload) =>
        authenticate(
          () => authService.signUp(payload),
          'Account created successfully.',
          'Unable to register. Please try again.',
        ),

      //Возвращает токен только своего поколения браузерной сессии.
      getAccessToken: () => {
        try {
          if (coordinator) {
            const sharedMarker = coordinator.getMarker()
            if (!sessionMarker || sharedMarker?.id !== sessionMarker.id) return null
          }
          return get().session?.accessToken ?? null
        } catch {
          return null
        }
      },

      //Восстанавливает сессию при запуске приложения под общей блокировкой.
      restoreSession: () => {
        if (pendingRestore) return pendingRestore
        if (!coordinator || pendingLogout || pendingRefresh || authenticationInProgress) {
          return Promise.resolve(false)
        }

        const sessionCoordinator = coordinator
        restoreCancelled = false

        function hasValidSnapshot(marker: AuthSessionMarker): boolean {
          const { user, session } = get()
          return Boolean(user && session &&
            isSameSessionMarker(sessionMarker, marker) &&
            Date.parse(session.accessTokenExpiresAt) > Date.now())
        }

        async function performRestore(): Promise<boolean> {
          try {
            return await runExclusive(async () => {
              //Читает маркер только после завершения операций других вкладок.
              const marker = sessionCoordinator.getMarker()
              if (!marker || marker.version === 0 || ignoredSessionId === marker.id || restoreCancelled) {
                return false
              }

              restoringMarkerId = marker.id

              //Сначала пытается получить актуальный токен из открытой вкладки.
              if (!isSameSessionMarker(sessionMarker, marker)) {
                await new Promise<void>((resolve) => {
                  const unsubscribe = store.subscribe(() => {
                    if (restoreCancelled || isSameSessionMarker(sessionMarker, marker)) finish()
                  })
                  const timer = setTimeout(finish, PEER_RESPONSE_TIMEOUT_MS)

                  function finish() {
                    clearTimeout(timer)
                    unsubscribe()
                    resolve()
                  }

                  publish({ type: 'request', marker })
                })
              }

              if (restoreCancelled || !isSameSessionMarker(sessionCoordinator.getMarker(), marker)) {
                return false
              }
              if (hasValidSnapshot(marker)) return true

              const previousUserId = get().user?.id

              //Резервирует ротацию Cookie так же, как при обычном Refresh.
              sessionCoordinator.setMarker({ ...marker, version: 0 })

              try {
                const result = await authService.refresh()

                if (!result.ok) {
                  const code = result.statusCode
                  const invalidateShared = code === 401 || code == null || code >= 500
                  sessionCoordinator.setMarker(invalidateShared ? null : marker)
                  return false
                }

                if (!result.session || !result.user.id ||
                  !result.session.accessToken ||
                  !(Date.parse(result.session.accessTokenExpiresAt) > Date.now()) ||
                  (previousUserId && previousUserId !== result.user.id)) {
                  sessionCoordinator.setMarker(null)
                  return false
                }

                const nextMarker = { ...marker, version: marker.version + 1 }
                sessionCoordinator.setMarker(nextMarker)

                if (!restoreCancelled) {
                  invalidateRefresh()
                  if (get().user?.id !== result.user.id) resetPlayback()
                  sessionMarker = nextMarker
                  set({
                    user: result.user,
                    session: result.session,
                    sessionRevision: revision,
                    status: 'idle',
                    message: null,
                    signOutError: null,
                  })
                }

                //Передаёт новую версию остальным вкладкам после успешной ротации.
                publish({
                  type: 'session',
                  marker: nextMarker,
                  userId: result.user.id,
                  session: result.session,
                })

                return !restoreCancelled
              } catch {
                //Не повторяет ротацию, если результат серверной операции неизвестен.
                sessionCoordinator.setMarker(null)
                return false
              }
            })
          } catch {
            return false
          }
        }

        const operation = Promise.resolve().then(performRestore).then((restored) => {
          if (!restored && (get().user || get().session)) clearSessionState()
          return restored
        }).finally(() => {
          pendingRestore = null
          restoringMarkerId = null
          set({ isRestoringSession: false })
        })

        pendingRestore = operation
        set({ isRestoringSession: true })
        return operation
      },

      //Обновляет токены без сброса воспроизведения.
      refreshSession: () => {
        if (refreshBlocked || pendingRestore) return Promise.resolve(false)
        if (pendingRefresh) return pendingRefresh

        const { user, session } = get()
        if (!user || !session) return Promise.resolve(false)

        const currentRevision = revision
        const currentUserId = user.id
        const originalToken = session.accessToken

        //Ожидает токен другой вкладки после получения общей блокировки.
        function waitForPeer(marker: AuthSessionMarker): Promise<void> {
          if (!coordinator || hasCurrentSessionVersion()) {
            return Promise.resolve()
          }

          return new Promise<void>((resolve) => {
            const unsubscribe = store.subscribe(() => {
              if (revision !== currentRevision ||
                isSameSessionMarker(sessionMarker, marker)) {
                finish()
              }
            })

            const timer = setTimeout(finish, PEER_RESPONSE_TIMEOUT_MS)

            function finish() {
              clearTimeout(timer)
              unsubscribe()
              resolve()
            }

            publish({ type: 'request', marker })
          })
        }

        //Проверяет поколение повторно уже внутри общей блокировки.
        async function performRefresh(): Promise<boolean> {
          try {
            return await runExclusive(async () => {
              if (revision !== currentRevision) return false

              if (!belongsToSharedSession()) {
                get().clearLocalSession()
                return false
              }

              const marker = coordinator?.getMarker() ?? null

              if (marker && !hasCurrentSessionVersion()) {
                await waitForPeer(marker)

                if (revision !== currentRevision) return false
                if (!belongsToSharedSession()) {
                  get().clearLocalSession()
                  return false
                }
              }

              //Не выполняет новую ротацию, если вкладка уже получила новый токен.
              if (
                coordinator &&
                hasCurrentSessionVersion() &&
                get().session?.accessToken !== originalToken &&
                get().session !== null
              ) {
                return true
              }

              //Оставляет признак незавершённой ротации на случай закрытия вкладки.
              if (coordinator && marker) {
                coordinator.setMarker({ ...marker, version: 0 })
              }

              let result: AuthResult

              try {
                result = await authService.refresh()
              } catch {
                if (coordinator && marker) {
                  coordinator.setMarker(get().isSigningOut ? marker : null)
                  if (revision === currentRevision && !get().isSigningOut) {
                    get().clearLocalSession()
                  }
                }
                return false
              }

              if (!result.ok) {
                const code = result.statusCode
                const invalidateShared = code === 401 || code == null || code >= 500

                if (coordinator && marker) {
                  //Logout может безопасно отозвать цепочку даже по старой Refresh Cookie.
                  coordinator.setMarker(
                    invalidateShared && !get().isSigningOut ? null : marker,
                  )
                }

                if (revision === currentRevision && !get().isSigningOut &&
                  (code === 401 || (coordinator && invalidateShared))) {
                  get().clearLocalSession()
                }

                return false
              }

              if (result.user.id !== currentUserId || !result.session) {
                coordinator?.setMarker(null)
                if (revision === currentRevision && !get().isSigningOut) {
                  get().clearLocalSession()
                }
                return false
              }

              if (coordinator && marker) {
                const nextMarker = { ...marker, version: marker.version + 1 }
                coordinator.setMarker(nextMarker)

                //Публикует результат для других вкладок, даже если локальная сессия уже закрыта.
                if (revision === currentRevision) {
                  sessionMarker = nextMarker
                  set({ session: result.session })
                }

                publish({
                  type: 'session',
                  marker: nextMarker,
                  userId: currentUserId,
                  session: result.session,
                })
              } else if (revision === currentRevision) {
                set({ session: result.session })
              }

              return revision === currentRevision
            })
          } catch {
            return false
          }
        }

        const operation = Promise.resolve().then(performRefresh).finally(() => {
          if (pendingRefresh === operation) pendingRefresh = null
        })

        pendingRefresh = operation
        return operation
      },

      //Очищает локальную сессию без вызова серверного Logout.
      clearLocalSession: () => {
        if (pendingLogout) return

        if (pendingRestore) restoreCancelled = true
        clearSessionState()

        if (pendingRestore) {
          ignoredSessionId = restoringMarkerId ?? ignoredSessionId
        }
      },

      //Завершает воспроизведение и отзывает текущую сессию на сервере.
      signOut: () => {
        if (pendingLogout) return pendingLogout

        if (authenticationInProgress || pendingRestore) {
          set({ signOutError: 'Please wait until authentication finishes.' })
          return Promise.resolve(false)
        }

        const currentRevision = revision
        const sessionId = sessionMarker?.id

        async function performLogout(): Promise<boolean> {
          try {
            //Сохраняет токен до отправки событий прослушивания.
            resetPlayback()
            await drainPlaybackEvents(currentRevision)

            //Ожидает уже начатую локальную ротацию без удержания общей блокировки.
            refreshBlocked = true
            await pendingRefresh

            await runExclusive(async () => {
              const sharedMarker = coordinator?.getMarker() ?? null

              //Не отзывает Cookie нового аккаунта из устаревшей вкладки.
              if (!coordinator ||
                (sessionId && sharedMarker?.id === sessionId && sharedMarker.version > 0)) {
                await authService.logout()
                coordinator?.setMarker(null)
              }

              invalidateRefresh()
              detachSession()

              set({
                user: null,
                sessionRevision: revision,
                session: null,
                status: 'idle',
                message: null,
                signOutError: null,
              })
            })

            return true
          } catch {
            set({ signOutError: 'Unable to sign out. Please try again.' })
            return false
          } finally {
            refreshBlocked = false
          }
        }

        const operation = Promise.resolve().then(performLogout).finally(() => {
          if (pendingLogout === operation) {
            pendingLogout = null
            set({ isSigningOut: false })
          }
        })

        pendingLogout = operation
        set({ isSigningOut: true, signOutError: null })
        return operation
      },
    }
  })

  //Принимает только сообщения актуального поколения браузерной сессии.
  function handleSessionMessage(message: AuthSessionMessage): void {
    if (message.marker.version === 0 || authenticationInProgress || refreshBlocked ||
      (pendingRestore && restoreCancelled)) return

    const { user, session, signOutError } = store.getState()

    if (message.type === 'request') {
      if (user && session && isSameSessionMarker(sessionMarker, message.marker)) {
        publish({
          type: 'session',
          marker: message.marker,
          userId: user.id,
          session,
        })
      }
      return
    }

    if (ignoredSessionId === message.marker.id) return

    if (sessionMarker?.id === message.marker.id) {
      if (user?.id !== message.userId ||
        message.marker.version <= sessionMarker.version) return

      sessionMarker = message.marker
      store.setState({ session: message.session })
      return
    }

    //Не переключает аккаунт во время завершения предыдущей сессии.
    if (pendingLogout || signOutError) return

    invalidateRefresh()
    resetPlayback()
    detachSession()
    sessionMarker = message.marker

    store.setState({
      user: { id: message.userId },
      session: message.session,
      sessionRevision: revision,
      status: 'success',
      message: null,
      signOutError: null,
    })
  }

  //Инвалидирует устаревшую вкладку и запрашивает актуальное состояние.
  function handleMarkerChange(marker: AuthSessionMarker | null): void {
    //Незавершённый вход может закончиться подтверждённой ошибкой.
    if (marker?.version === 0 || authenticationInProgress || pendingLogout) return

    if (
      sessionMarker &&
      (!marker || sessionMarker.id !== marker.id)
    ) {
      clearSessionState()
    }

    if (marker && ignoredSessionId !== marker.id &&
      !isSameSessionMarker(sessionMarker, marker)) {
      publish({ type: 'request', marker })
    }
  }

  //Подключает обмен сообщениями при создании хранилища.
  if (coordinator) {
    try {
      coordinator.subscribe(handleSessionMessage, handleMarkerChange)
      coordinationReady = true
      handleMarkerChange(coordinator.getMarker())
    } catch {
      //При отсутствии координации серверные операции не выполняются.
      coordinationReady = false
    }
  }

  return store
}

//Создание единственного экземпляра Store для приложения.
export const useAuthStore = createAuthStore(
  dependencies.authService,
  () => dependencies.playerEngine.reset(),
  waitForPlaybackEvents,
  createAuthSessionCoordinator(),
)

//Предоставляет актуальный Access Token.
function getAccessToken(): string | null {
  return useAuthStore.getState().getAccessToken()
}

//Предоставление токена для общего HTTP-клиента.
setAccessTokenProvider(getAccessToken)

//Предоставление токена для отправки статистики прослушивания.
setPlaybackAccessTokenProvider(getAccessToken)

//Регистрирует обновление сессии и источник идентичности пользователя.
setSessionRefreshProvider(
  () => useAuthStore.getState().refreshSession(),
  () => useAuthStore.getState().sessionRevision,
)

//Регистрирует обновление сессии для безопасного повтора Playback Events.
setPlaybackSessionProvider({
  getRevision: () => useAuthStore.getState().sessionRevision,
  refresh: () => useAuthStore.getState().refreshSession(),
})
