//Проверяет, что происходит с входом после перезагрузки страницы

import { describe, expect, it, vi } from 'vitest'

import { createAuthStore } from '../../../src/store/auth.store'
import type { IAuthService } from '../../../src/interfaces/auth-service.interface'
import type { AuthResult } from '../../../src/types/auth'
import { createCoordinatorHub } from '../../helpers/auth-coordinator.fixture'

//Ненастоящий успешный ответ сервера с нужным токеном
function success(accessToken: string): AuthResult {
  return {
    ok: true,
    user: { id: 'user-1' },
    session: { accessToken, accessTokenExpiresAt: '2030-01-01T00:00:00.000Z' },
  }
}

//Входит, закрывает страницу и открывает снова: новый store — это перезагрузка
async function signInAndReload(refreshAnswer: AuthResult) {
  const hub = createCoordinatorHub()
  const service = {
    signIn: vi.fn<IAuthService['signIn']>().mockResolvedValue(success('old-token')),
    signUp: vi.fn<IAuthService['signUp']>(),
    refresh: vi.fn<IAuthService['refresh']>().mockResolvedValue(refreshAnswer),
    logout: vi.fn<IAuthService['logout']>(),
  }

  const oldTab = hub.create()
  const oldPage = createAuthStore(service, undefined, undefined, oldTab)
  await oldPage.getState().signIn({ email: 'user@example.com', password: 'password123' })
  oldTab.dispose()

  const page = createAuthStore(service, undefined, undefined, hub.create())
  return { hub, page, service }
}

describe('session after a page reload', () => {
  //Сервер согласился: пользователь остаётся в аккаунте
  it('keeps the user signed in', async () => {
    const { page, service } = await signInAndReload(success('new-token'))
    expect(page.getState().restoring).toBe(true)

    await page.getState().restoreSession()

    expect(page.getState().user?.id).toBe('user-1')
    expect(page.getState().getAccessToken()).toBe('new-token')
    expect(page.getState().restoring).toBe(false)
    expect(service.refresh).toHaveBeenCalledTimes(1)
  })

  //Сервер отказал: нужно войти заново
  it('asks to sign in again when the server refuses the session', async () => {
    const { hub, page } = await signInAndReload({
      ok: false,
      message: 'Session expired',
      statusCode: 401,
    })

    await page.getState().restoreSession()

    expect(page.getState().user).toBeNull()
    expect(page.getState().restoring).toBe(false)
    expect(hub.getMarker()).toBeNull()
  })

  //Входа не было: лишний запрос на сервер не отправляем
  it('does not ask the server when nobody was signed in', async () => {
    const refresh = vi.fn<IAuthService['refresh']>()
    const service = { signIn: vi.fn(), signUp: vi.fn(), refresh, logout: vi.fn() }
    const page = createAuthStore(service, undefined, undefined, createCoordinatorHub().create())

    await page.getState().restoreSession()

    expect(page.getState().restoring).toBe(false)
    expect(refresh).not.toHaveBeenCalled()
  })
})