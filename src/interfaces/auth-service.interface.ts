//Контракт сервиса авторизации Liner Web Frontend.
//Не зависит от Mock или конкретного HTTP-клиента.

import type {
  AuthResult,
  SignInPayload,
  SignUpPayload,
} from '../types/auth'

export interface IAuthService {
  //Выполняет вход пользователя.
  signIn(payload: SignInPayload): Promise<AuthResult>

  //Регистрирует нового пользователя.
  signUp(payload: SignUpPayload): Promise<AuthResult>

  //Обновляет пользовательскую сессию.
  refresh(): Promise<AuthResult>

  //Завершает пользовательскую сессию на сервере.
  logout(): Promise<void>
}