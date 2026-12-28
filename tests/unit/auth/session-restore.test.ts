//Проверяет восстановление сессии из Refresh Cookie и координацию вкладок.

import { describe, expect, it, vi } from 'vitest'
import { createAuthStore } from '../../../src/store/auth.store'
import type { IAuthService } from '../../../src/interfaces/auth-service.interface'
import type { AuthResult } from '../../../src/types/auth'
import { createCoordinatorHub } from '../../helpers/auth-coordinator.fixture'

const credentials = { email: 'user@example.com', password: 'password123' }
const marker = { id: 'existing-session', version: 1 }

function success(token = 'renewed', expiresAt = '2030-01-01T00:00:00.000Z'): AuthResult {
  return {
    ok: true,
    user: { id: 'user-1' },
    session: { accessToken: token, accessTokenExpiresAt: expiresAt },
  }
}

function setup(initialMarker: typeof marker | null = marker) {
  const hub = createCoordinatorHub()
  const coordinator = hub.create()
  coordinator.setMarker(initialMarker)
  const service = {
    signIn: vi.fn<IAuthService['signIn']>().mockResolvedValue(success('initial')),
    signUp: vi.fn<IAuthService['signUp']>().mockResolvedValue(success('initial')),
    refresh: vi.fn<IAuthService['refresh']>().mockResolvedValue(success()),
    logout: vi.fn<IAuthService['logout']>().mockResolvedValue(undefined),
  }
  const store = createAuthStore(service, undefined, undefined, coordinator)
  return { hub, coordinator, service, store }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

describe('Session restoration', () => {
  it('does not refresh without a saved session marker', async () => {
    const { store, service } = setup(null)
    expect(await store.getState().restoreSession()).toBe(false)
    expect(service.refresh).not.toHaveBeenCalled()
    expect(store.getState().user).toBeNull()
    expect(store.getState().isRestoringSession).toBe(false)
  })

  it('restores a session after the original tab is closed or reloaded', async () => {
    const { hub, coordinator, store, service } = setup(null)
    expect(await store.getState().signIn(credentials)).toBe(true)
    const original = hub.getMarker()!
    coordinator.dispose()
    const reopened = createAuthStore(service, undefined, undefined, hub.create())
    expect(reopened.getState().user).toBeNull()
    const restore = reopened.getState().restoreSession()
    expect(reopened.getState().isRestoringSession).toBe(true)
    expect(await restore).toBe(true)
    expect(reopened.getState().user?.id).toBe('user-1')
    expect(reopened.getState().getAccessToken()).toBe('renewed')
    expect(reopened.getState().isRestoringSession).toBe(false)
    expect(service.refresh).toHaveBeenCalledTimes(1)
    expect(hub.getMarker()).toEqual({ ...original, version: 2 })
  })

  it('shares one in-flight restoration in the same tab', async () => {
    const { store, service, hub } = setup()
    const result = deferred<AuthResult>()
    service.refresh.mockReturnValueOnce(result.promise)
    const first = store.getState().restoreSession()
    const second = store.getState().restoreSession()
    expect(first).toBe(second)
    await vi.waitFor(() => expect(hub.getMarker()?.version).toBe(0), { timeout: 2000 })
    result.resolve(success())
    expect(await Promise.all([first, second])).toEqual([true, true])
    expect(service.refresh).toHaveBeenCalledTimes(1)
  })

  it('uses a current access token from another tab without rotating the cookie', async () => {
    const { hub, service, store } = setup(null)
    await store.getState().signIn(credentials)
    const reopened = createAuthStore(service, undefined, undefined, hub.create())
    expect(await reopened.getState().restoreSession()).toBe(true)
    expect(reopened.getState().getAccessToken()).toBe('initial')
    expect(service.refresh).not.toHaveBeenCalled()
    expect(hub.getMarker()?.version).toBe(1)
  })

  it('rotates an expired peer snapshot instead of treating it as restored', async () => {
    const { hub, service, store } = setup(null)
    service.signIn.mockResolvedValueOnce(success('expired', '2000-01-01T00:00:00.000Z'))
    await store.getState().signIn(credentials)
    const reopened = createAuthStore(service, undefined, undefined, hub.create())
    expect(await reopened.getState().restoreSession()).toBe(true)
    expect(reopened.getState().getAccessToken()).toBe('renewed')
    expect(service.refresh).toHaveBeenCalledTimes(1)
    expect(hub.getMarker()?.version).toBe(2)
  })

  it('serializes simultaneous restoration and shares the renewed token', async () => {
    const { hub, service, store } = setup()
    const second = createAuthStore(service, undefined, undefined, hub.create())
    expect(await Promise.all([
      store.getState().restoreSession(),
      second.getState().restoreSession(),
    ])).toEqual([true, true])
    expect(service.refresh).toHaveBeenCalledTimes(1)
    expect(store.getState().getAccessToken()).toBe('renewed')
    expect(second.getState().getAccessToken()).toBe('renewed')
    expect(hub.getMarker()?.version).toBe(2)
  })

  it('waits for a running refresh before choosing a session version', async () => {
    const { hub, service, store } = setup(null)
    await store.getState().signIn(credentials)
    const response = deferred<AuthResult>()
    service.refresh.mockReturnValueOnce(response.promise)
    const refresh = store.getState().refreshSession()
    await vi.waitFor(() => expect(hub.getMarker()?.version).toBe(0))
    const second = createAuthStore(service, undefined, undefined, hub.create())
    const restore = second.getState().restoreSession()
    response.resolve(success())
    expect(await refresh).toBe(true)
    expect(await restore).toBe(true)
    expect(second.getState().getAccessToken()).toBe('renewed')
    expect(service.refresh).toHaveBeenCalledTimes(1)
  })

  it('restores the new account if another tab replaces the old one while startup waits', async () => {
    const { hub, service, store } = setup(null)
    await store.getState().signIn(credentials)
    const second = createAuthStore(service, undefined, undefined, hub.create())
    await vi.waitFor(() => expect(second.getState().getAccessToken()).toBe('initial'))
    const response = deferred<AuthResult>()
    service.signIn.mockReturnValueOnce(response.promise)
    const login = store.getState().signIn(credentials)
    await vi.waitFor(() => expect(hub.getMarker()?.version).toBe(0))
    const restore = second.getState().restoreSession()
    response.resolve({
      ok: true,
      user: { id: 'user-2' },
      session: { accessToken: 'different-account', accessTokenExpiresAt: '2030-01-01T00:00:00.000Z' },
    })
    expect(await login).toBe(true)
    expect(await restore).toBe(true)
    expect(second.getState().user?.id).toBe('user-2')
    expect(service.refresh).not.toHaveBeenCalled()
  })

  it('does not reuse a cookie after an abandoned rotation', async () => {
    const { store, service, hub } = setup({ ...marker, version: 0 })
    expect(await store.getState().restoreSession()).toBe(false)
    expect(service.refresh).not.toHaveBeenCalled()
    expect(hub.getMarker()?.version).toBe(0)
    expect(store.getState().session).toBeNull()
  })

  it('does not rotate a cookie after another tab has logged out', async () => {
    const { store, service, hub } = setup(null)
    await store.getState().signIn(credentials)
    const logout = store.getState().signOut()
    const second = createAuthStore(service, undefined, undefined, hub.create())
    await logout
    expect(await second.getState().restoreSession()).toBe(false)
    expect(second.getState().user).toBeNull()
    expect(service.refresh).not.toHaveBeenCalled()
    expect(hub.getMarker()).toBeNull()
  })

  it.each([401, 500, null])('clears the marker after failed refresh (%s)', async (statusCode) => {
    const { service, hub, store } = setup()
    service.refresh.mockResolvedValueOnce({ ok: false, statusCode, message: 'Rejected' })
    expect(await store.getState().restoreSession()).toBe(false)
    expect(store.getState().user).toBeNull()
    expect(store.getState().isRestoringSession).toBe(false)
    expect(hub.getMarker()).toBeNull()
    expect(await store.getState().restoreSession()).toBe(false)
    expect(service.refresh).toHaveBeenCalledTimes(1)
  })

  it('preserves the marker after a confirmed rate-limit response', async () => {
    const { service, hub, store } = setup()
    service.refresh.mockResolvedValueOnce({ ok: false, statusCode: 429, message: 'Rate limited' })
    expect(await store.getState().restoreSession()).toBe(false)
    expect(hub.getMarker()).toEqual(marker)
    expect(store.getState().session).toBeNull()
    expect(await store.getState().restoreSession()).toBe(true)
    expect(hub.getMarker()?.version).toBe(2)
  })

  it('clears the marker on an unexpected exception', async () => {
    const { service, store, hub } = setup()
    service.refresh.mockRejectedValueOnce(new Error('Network lost'))
    expect(await store.getState().restoreSession()).toBe(false)
    expect(hub.getMarker()).toBeNull()
    expect(store.getState().isRestoringSession).toBe(false)
  })

  it('does not accept an invalid successful response without a session', async () => {
    const { store, service, hub } = setup()
    service.refresh.mockResolvedValueOnce({ ok: true, user: { id: 'user-1' } })
    expect(await store.getState().restoreSession()).toBe(false)
    expect(hub.getMarker()).toBeNull()
    expect(store.getState().user).toBeNull()
  })

  it('does not revive a locally cleared session after a late response', async () => {
    const { store, service, hub } = setup()
    const response = deferred<AuthResult>()
    service.refresh.mockReturnValueOnce(response.promise)
    const restoration = store.getState().restoreSession()
    await vi.waitFor(() => expect(hub.getMarker()?.version).toBe(0), { timeout: 2000 })
    store.getState().clearLocalSession()
    response.resolve(success())
    expect(await restoration).toBe(false)
    expect(store.getState().user).toBeNull()
    expect(store.getState().getAccessToken()).toBeNull()
    expect(await store.getState().restoreSession()).toBe(false)
    expect(service.refresh).toHaveBeenCalledTimes(1)
  })

  it('does not call refresh if secure coordination is unavailable', async () => {
    const { service, coordinator } = setup()
    const store = createAuthStore(service, undefined, undefined, {
      ...coordinator,
      runExclusive: async () => { throw new Error('Locks unavailable') },
    })
    expect(await store.getState().restoreSession()).toBe(false)
    expect(service.refresh).not.toHaveBeenCalled()
    expect(store.getState().isRestoringSession).toBe(false)
  })
})
