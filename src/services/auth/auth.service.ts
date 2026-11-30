//сервис регистрации и авторизации через Liner Web Backend.

import * as authApi from '../../api/endpoints/auth.api'
import { normalizeHttpError } from '../../api/clients/http-error'

import type { IAuthService } from '../../interfaces/auth-service.interface'
import type {
  AuthResult,
  SignInPayload,
  SignUpPayload,
} from '../../types/auth'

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
    return {
      ok: false,
      message: normalizeHttpError(error).message,
    }
  }
}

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
    return {
      ok: false,
      message: normalizeHttpError(error).message,
    }
  }

  const result = await signIn({
    email,
    password: payload.password,
  })

  if (!result.ok) {
    return {
      ok: false,
      message: 'Account created successfully. Please sign in manually.',
    }
  }

  return result
}

export const authService: IAuthService = {
  signIn,
  signUp,
}