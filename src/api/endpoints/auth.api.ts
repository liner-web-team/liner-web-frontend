//HTTP-запросы регистрации, авторизации и обновления сессии.

import { httpClient } from '../clients/http-client'

import type {
  RegisterRequest,
  RegisterResponse,
  LoginRequest,
  LoginResponse,
  CurrentUserResponse,
} from '../../types/auth-api'

//Регистрирует нового пользователя.
export async function register(
  payload: RegisterRequest,
): Promise<RegisterResponse> {
  const response = await httpClient.post<RegisterResponse>(
    '/auth/register',
    payload,
  )

  return response.data
}

//Выполняет вход и получает данные пользовательской сессии.
export async function login(
  payload: LoginRequest,
): Promise<LoginResponse> {
  const response = await httpClient.post<LoginResponse>(
    '/auth/login',
    payload,
    {
      withCredentials: true,
    },
  )

  return response.data
}

//Обновляет пользовательскую сессию через HttpOnly Cookie.
export async function refresh(): Promise<LoginResponse> {
  const response = await httpClient.post<LoginResponse>(
    '/auth/refresh',
    {},
    {
      withCredentials: true,
    },
  )

  return response.data
}

//Получает данные авторизованного пользователя.
export async function getCurrentUser(): Promise<CurrentUserResponse> {
  const response = await httpClient.get<CurrentUserResponse>('/auth/me')

  return response.data
}

//Завершает пользовательскую сессию через HttpOnly Cookie.
export async function logout(): Promise<void> {
  await httpClient.post<void>(
    '/auth/logout',
    {},
    {
      withCredentials: true,
    },
  )
}