// HTTP-запросы регистрации, авторизации и получения пользователя.

import { httpClient } from '../clients/http-client'

import type {
  RegisterRequest,
  RegisterResponse,
  LoginRequest,
  LoginResponse,
  CurrentUserResponse,
} from '../../types/auth-api'

export async function register(
  payload: RegisterRequest,
): Promise<RegisterResponse> {
  const response = await httpClient.post<RegisterResponse>(
    '/auth/register',
    payload,
  )

  return response.data
}

export async function login(
  payload: LoginRequest,
): Promise<LoginResponse> {
  const response = await httpClient.post<LoginResponse>(
    '/auth/login',
    payload,
  )

  return response.data
}

export async function getCurrentUser(): Promise<CurrentUserResponse> {
  const response = await httpClient.get<CurrentUserResponse>('/auth/me')

  return response.data
}