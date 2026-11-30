// Общий HTTP-клиент для взаимодействия с Liner Web Backend.

import axios from 'axios'

import { env } from '../../config/env'
import { normalizeHttpError } from './http-error'

let accessTokenProvider: () => string | null = () => null

export function setAccessTokenProvider(
  provider: () => string | null,
): void {
  accessTokenProvider = provider
}

export const httpClient = axios.create({
  baseURL: env.apiUrl,
  timeout: 10_000,
})

httpClient.interceptors.request.use((config) => {
  const accessToken = accessTokenProvider()

  if (accessToken && !config.headers.has('Authorization')) {
    config.headers.set('Authorization', `Bearer ${accessToken}`)
  }

  return config
})

httpClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(normalizeHttpError(error)),
)