//Хранилище авторизации Liner Web Frontend.
//Получает сервис авторизации через Dependency Injection.

import { create } from 'zustand'

import {
  dependencies,
  setPlaybackAccessTokenProvider,
  setPlaybackSessionProvider,
  waitForPlaybackEvents,
} from '../config/dependencies'

import type { IAuthService } from '../interfaces/auth-service.interface'

import { setAccessTokenProvider, setSessionRefreshProvider } from '../api/clients/http-client'

import type {
  AuthUser,
  AuthSession,
  SignInPayload,
  SignUpPayload,
} from '../types/auth'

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
  isSigningOut: boolean
  signOutError: string | null
  clearLocalSession: () => void
  signOut: () => Promise<boolean>
}

//Фабрика Zustand Store с внедрением сервиса авторизации.
export function createAuthStore(
  authService: IAuthService,
  resetPlayback: () => void = () => {},
  drainPlaybackEvents: (revision: number) => Promise<void> = async () => undefined,
) {
  let pendingRefresh: Promise<boolean> | null = null
  let pendingLogout: Promise<boolean> | null = null
  let authenticationInProgress = false
  let refreshBlocked = false
  let revision = 0

  //Отменяет применение результата предыдущего обновления сессии.
  function invalidateRefresh(): void {
    revision++
    pendingRefresh = null
  }

  return create<AuthState>((set, get) => ({
    user: null,
    sessionRevision: 0,
    session: null,
    status: 'idle',
    message: null,
    isSigningOut: false,
    signOutError: null,

    //Обновляет пользователя после завершения предыдущей сессии.
    setUser: (user) => {
      if (pendingLogout) return

      invalidateRefresh()
      resetPlayback()
      set({ user, session: null, sessionRevision: revision, signOutError: null })
    },

    //Очищает сообщения авторизации.
    clearFeedback: () =>
      set({ status: 'idle', message: null }),

    //Выполняет вход и обновляет сессию авторизации.
    signIn: async (payload) => {
      if (pendingLogout || authenticationInProgress) return false

      authenticationInProgress = true
      set({ status: 'loading', message: null })

      try {
        const result = await authService.signIn(payload)

        if (!result.ok) {
          set({
            status: 'error',
            message: result.message,
          })
          return false
        }

        invalidateRefresh()
        resetPlayback()

        set({
          sessionRevision: revision,
          user: result.user,
          session: result.session ?? null,
          status: 'success',
          message: 'Signed in successfully.',
          signOutError: null,
        })

        return true
      } catch {
        set({
          status: 'error',
          message: 'Unable to sign in. Please try again.',
        })
        return false
      } finally {
        authenticationInProgress = false
      }
    },

    //Регистрирует пользователя и обновляет сессию авторизации.
    signUp: async (payload) => {
      if (pendingLogout || authenticationInProgress) return false

      authenticationInProgress = true
      set({ status: 'loading', message: null })

      try {
        const result = await authService.signUp(payload)

        if (!result.ok) {
          set({
            status: 'error',
            message: result.message,
          })
          return false
        }

        invalidateRefresh()
        resetPlayback()

        set({
          sessionRevision: revision,
          user: result.user,
          session: result.session ?? null,
          status: 'success',
          message: 'Account created successfully.',
          signOutError: null,
        })

        return true
      } catch {
        set({
          status: 'error',
          message: 'Unable to register. Please try again.',
        })
        return false
      } finally {
        authenticationInProgress = false
      }
    },

    //Обновляет токены текущего пользователя без сброса воспроизведения.
    refreshSession: () => {
      if (refreshBlocked) return Promise.resolve(false)

      if (pendingRefresh) {
        return pendingRefresh
      }

      const { user, session } = get()

      if (!user || !session) {
        return Promise.resolve(false)
      }

      const currentRevision = revision

      //Выполняет обновление и проверяет принадлежность результата текущей сессии.
      async function performRefresh(): Promise<boolean> {
        try {
          const result = await authService.refresh()

          if (revision !== currentRevision) {
            return false
          }

          if (!result.ok) {
            if (result.statusCode === 401 && !get().isSigningOut) {
              get().clearLocalSession()
            }

            return false
          }

          if (result.user.id !== user?.id || !result.session) {
            if (!get().isSigningOut) get().clearLocalSession()
            return false
          }

          set({ session: result.session })
          return true
        } catch {
          return false
        }
      }

      const operation = Promise.resolve().then(performRefresh).finally(() => {
        if (pendingRefresh === operation) {
          pendingRefresh = null
        }
      })

      pendingRefresh = operation
      return operation
    },

    //Очищает локальную сессию без вызова серверного Logout.
    clearLocalSession: () => {
      if (pendingLogout) return

      invalidateRefresh()
      resetPlayback()

      set({
        user: null,
        sessionRevision: revision,
        session: null,
        status: 'idle',
        message: null,
        isSigningOut: false,
        signOutError: null,
      })
    },

    //Завершает воспроизведение и отзывает текущую сессию на сервере.
    signOut: () => {
      if (pendingLogout) return pendingLogout

      if (authenticationInProgress) {
        set({ signOutError: 'Please wait until authentication finishes.' })
        return Promise.resolve(false)
      }

      const currentRevision = revision

      async function performLogout(): Promise<boolean> {
        try {
          //Старый токен сохраняется до отправки событий прослушивания.
          resetPlayback()
          await drainPlaybackEvents(currentRevision)

          //Запрещает новые Refresh и ожидает уже начатую ротацию.
          refreshBlocked = true
          await pendingRefresh

          await authService.logout()

          //Очищает локальную сессию только после подтверждения сервера.
          invalidateRefresh()
          set({
            user: null,
            sessionRevision: revision,
            session: null,
            status: 'idle',
            message: null,
            signOutError: null,
          })
          return true
        } catch {
          set({ signOutError: 'Unable to sign out. Please try again.' })
          return false
        } finally {
          refreshBlocked = false
        }
      }

      //Регистрирует одну операцию Logout до запуска асинхронных действий.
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
  }))
}

//Создание единственного экземпляра Store для приложения.
export const useAuthStore = createAuthStore(
  dependencies.authService,
  () => dependencies.playerEngine.reset(),
  waitForPlaybackEvents,
)

//Предоставляет актуальный Access Token.
function getAccessToken(): string | null {
  return useAuthStore.getState().session?.accessToken ?? null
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
