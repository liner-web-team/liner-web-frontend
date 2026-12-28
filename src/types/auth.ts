export type AuthMode = 'signin' | 'signup'

//Внутренняя модель авторизованного пользователя.
export type AuthUser = {
  id: string
  name?: string
  email?: string
}

export type SignInPayload = {
  email: string
  password: string
}

export type SignUpPayload = {
  username: string
  email: string
  password: string
  confirmPassword: string
}

//Результат выполнения операции авторизации.
export type AuthResult =
  | {
      ok: true
      user: AuthUser
      session?: AuthSession
    }
  | {
      ok: false
      message: string
      statusCode?: number | null
      code?: string
    }

//Данные сессии авторизованного пользователя.
export type AuthSession = {
  accessToken: string
  accessTokenExpiresAt: string
}