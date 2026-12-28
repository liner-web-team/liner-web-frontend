//Общий HTTP-клиент для взаимодействия с Liner Web Backend.

import axios, { type InternalAxiosRequestConfig } from 'axios'

import { env } from '../../config/env'
import { normalizeHttpError } from './http-error'

type SessionRequestConfig = InternalAxiosRequestConfig & {
  linerSession?: { identity: number; token: string; retried: boolean }
}

let accessTokenProvider: () => string | null = () => null
let refreshProvider: () => Promise<boolean> = async () => false
let identityProvider: () => number | null = () => null

//Регистрирует источник Access Token.
export function setAccessTokenProvider(provider: () => string | null): void {
  accessTokenProvider = provider
}

//Регистрирует обновление сессии без прямой зависимости от Store.
export function setSessionRefreshProvider(
  refresh: () => Promise<boolean>,
  identity: () => number | null,
): void {
  refreshProvider = refresh
  identityProvider = identity
}

export const httpClient = axios.create({
  baseURL: env.apiUrl,
  timeout: 10_000,
})

//Исключает операции авторизации из автоматического обновления.
function isPublicAuthRequest(url: string | undefined): boolean {
  const path = url?.split('?')[0]?.replace(/\/$/, '')

  return (
    path === '/auth/login' ||
    path === '/auth/register' ||
    path === '/auth/refresh' ||
    path === '/auth/logout'
  )
}

//Добавляет токен и фиксирует принадлежность защищённого запроса сессии.
httpClient.interceptors.request.use((config: SessionRequestConfig) => {
  if (isPublicAuthRequest(config.url)) return config

  const accessToken = accessTokenProvider()
  const identity = identityProvider()

  if (config.linerSession?.retried) {
    if (identity !== config.linerSession.identity || !accessToken) {
      throw normalizeHttpError(new axios.CanceledError('Session changed.'))
    }
    config.headers.set('Authorization', `Bearer ${accessToken}`)
    return config
  }

  if (accessToken && !config.headers.has('Authorization')) {
    config.headers.set('Authorization', `Bearer ${accessToken}`)
    if (identity !== null) {
      config.linerSession = { identity, token: accessToken, retried: false }
    }
  }

  return config
})

//Обновляет сессию при 401 и повторяет исходный запрос не более одного раза.
httpClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    const failure = normalizeHttpError(error)
    if (!axios.isAxiosError(error) || failure.statusCode !== 401) throw failure

    const config = error.config as SessionRequestConfig | undefined
    const session = config?.linerSession
    if (!config || !session || session.retried || config.signal?.aborted ||
      isPublicAuthRequest(config.url) || identityProvider() !== session.identity) {
      throw failure
    }

    const currentToken = accessTokenProvider()
    if (!currentToken) throw failure

    if (currentToken === session.token) {
      if (!(await refreshProvider())) throw failure
    }

    const nextToken = accessTokenProvider()
    if (!nextToken || identityProvider() !== session.identity || config.signal?.aborted) {
      throw failure
    }

    config.linerSession = { ...session, retried: true }
    config.headers.set('Authorization', `Bearer ${nextToken}`)
    return httpClient.request(config)
  },
)
