//Хранилище авторизации Liner Web Frontend.
//Получает сервис авторизации через Dependency Injection.

import { create } from 'zustand'

import {
  dependencies,
  setPlaybackAccessTokenProvider,
  setPlaybackSessionProvider,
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
  signOut: () => void
}

//Фабрика Zustand Store с внедрением сервиса авторизации.
export function createAuthStore(
  authService: IAuthService,
  resetPlayback: () => void = () => {},
) {
  let pendingRefresh: Promise<boolean> | null = null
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

    //Обновляет пользователя после завершения предыдущей сессии.
    setUser: (user) => {
      invalidateRefresh()
      resetPlayback()
      set({ user, session: null, sessionRevision: revision })
    },

    //Очищает сообщения авторизации.
    clearFeedback: () =>
      set({ status: 'idle', message: null }),

    //Выполняет вход и обновляет сессию авторизации.
    signIn: async (payload) => {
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
        })

        return true
      } catch {
        set({
          status: 'error',
          message: 'Unable to sign in. Please try again.',
        })
        return false
      }
    },

    //Регистрирует пользователя и обновляет сессию авторизации.
    signUp: async (payload) => {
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
        })

        return true
      } catch {
        set({
          status: 'error',
          message: 'Unable to register. Please try again.',
        })
        return false
      }
    },

    //Обновляет токены текущего пользователя без сброса воспроизведения.
    refreshSession: () => {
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
            if (result.statusCode === 401) {
              get().signOut()
            }

            return false
          }

          if (result.user.id !== user?.id || !result.session) {
            get().signOut()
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

    //Завершает воспроизведение и очищает данные авторизации.
    signOut: () => {
      invalidateRefresh()
      resetPlayback()

      set({
        user: null,
        sessionRevision: revision,
        session: null,
        status: 'idle',
        message: null,
      })
    },
  }))
}

//Создание единственного экземпляра Store для приложения.
export const useAuthStore = createAuthStore(
  dependencies.authService,
  () => dependencies.playerEngine.reset(),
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
