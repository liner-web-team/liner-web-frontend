// Регистрация зависимостей Liner Web Frontend.
// Здесь выбираются конкретные реализации сервисных интерфейсов.

import type { IAuthService } from '../interfaces/auth-service.interface'
import { authService } from '../services/auth/auth.service'

export const dependencies: {
  authService: IAuthService
} = {
  authService,
}