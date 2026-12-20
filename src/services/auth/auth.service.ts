//Сервис регистрации, авторизации и обновления сессии через Liner Web Backend.

import * as authApi from '../../api/endpoints/auth.api'
import { normalizeHttpError } from '../../api/clients/http-error'

import type { IAuthService } from '../../interfaces/auth-service.interface'
import type {
  AuthResult,
  SignInPayload,
  SignUpPayload,
} from '../../types/auth'

//Преобразует HTTP-ошибку в результат операции авторизации.
function createAuthFailure(error: unknown): AuthResult {
  const httpError = normalizeHttpError(error)

  return {
    ok: false,
    message: httpError.message,
    statusCode: httpError.statusCode,
    code: httpError.code,
  }
}

//Выполняет вход пользователя.
async function signIn(payload: SignInPayload): Promise<AuthResult> {
  try {
    const response = await authApi.login({
      email: payload.email.trim(),
      password: payload.password,
    })

    return {
      ok: true,
      user: {
        id: response.user.id,
      },
      session: {
        accessToken: response.accessToken,
        accessTokenExpiresAt: response.accessTokenExpiresAt,
      },
    }
  } catch (error) {
    return createAuthFailure(error)
  }
}

//Регистрирует пользователя и выполняет автоматический вход.
async function signUp(payload: SignUpPayload): Promise<AuthResult> {
  const username = payload.username.trim()
  const email = payload.email.trim()

  try {
    await authApi.register({
      username,
      displayName: username,
      email,
      password: payload.password,
    })
  } catch (error) {
    return createAuthFailure(error)
  }

  const result = await signIn({
    email,
    password: payload.password,
  })

  if (!result.ok) {
    return {
      ...result,
      message: 'Account created successfully. Please sign in manually.',
    }
  }

  return result
}

//Обновляет пользовательскую сессию через Web Backend.
async function refresh(): Promise<AuthResult> {
  try {
    const response = await authApi.refresh()

    return {
      ok: true,
      user: {
        id: response.user.id,
      },
      session: {
        accessToken: response.accessToken,
        accessTokenExpiresAt: response.accessTokenExpiresAt,
      },
    }
  } catch (error) {
    return createAuthFailure(error)
  }
}
//Завершает пользовательскую сессию через Web Backend.
async function logout(): Promise<void> {
  await authApi.logout()
}
export const authService: IAuthService = {
  signIn,
  signUp,
  refresh,
  logout,
}