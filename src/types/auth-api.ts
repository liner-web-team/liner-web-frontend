// Контракты HTTP-запросов и ответов авторизации Liner Web Backend.

export interface RegisterRequest {
  email: string
  password: string
  username: string
  displayName: string
}

export interface RegisterResponse {
  userId: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface LoginResponse {
  accessToken: string
  accessTokenExpiresAt: string
  user: {
    id: string
  }
}

export interface CurrentUserResponse {
  user: {
    id: string
  }
}