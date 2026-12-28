//Проверяет координацию операций авторизации между независимыми Store.

import { describe, expect, it, vi } from 'vitest'

import { createAuthStore } from '../../../src/store/auth.store'
import type { IAuthService } from '../../../src/interfaces/auth-service.interface'
import type { AuthResult } from '../../../src/types/auth'
import { createCoordinatorHub } from '../../helpers/auth-coordinator.fixture'

const credentials = { email: 'user@example.com', password: 'password123' }

function success(userId: string, accessToken: string): AuthResult {
  return {
    ok: true,
    user: { id: userId },
    session: { accessToken, accessTokenExpiresAt: '2030-01-01T00:00:00.000Z' },
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

async function setup() {
  const hub = createCoordinatorHub()
  const service = {
    signIn: vi.fn<IAuthService['signIn']>().mockResolvedValue(success('user-1', 'initial')),
    signUp: vi.fn<IAuthService['signUp']>().mockResolvedValue(success('user-1', 'registered')),
    refresh: vi.fn<IAuthService['refresh']>().mockResolvedValue(success('user-1', 'renewed')),
    logout: vi.fn<IAuthService['logout']>().mockResolvedValue(undefined),
  }
  const resetA = vi.fn()
  const resetB = vi.fn()
  const drainA = vi.fn<(revision: number) => Promise<void>>().mockResolvedValue(undefined)
  const drainB = vi.fn<(revision: number) => Promise<void>>().mockResolvedValue(undefined)
  const coordinatorA = hub.create()
  const coordinatorB = hub.create()
  const a = createAuthStore(service, resetA, drainA, coordinatorA)
  const b = createAuthStore(service, resetB, drainB, coordinatorB)

  expect(await a.getState().signIn(credentials)).toBe(true)
  await vi.waitFor(() => expect(b.getState().session?.accessToken).toBe('initial'))
  resetA.mockClear()
  resetB.mockClear()

  return { hub, service, a, b, resetA, resetB, drainA, drainB, coordinatorA, coordinatorB }
}

describe('Cross-tab auth session coordination', () => {
  it('shares a successful login and its browser session marker', async () => {
    const { hub, service, a, b } = await setup()

    expect(hub.getMarker()).toEqual({ id: expect.any(String), version: 1 })
    expect(a.getState().user?.id).toBe('user-1')
    expect(b.getState().user?.id).toBe('user-1')
    expect(b.getState().getAccessToken()).toBe('initial')
    expect(service.signIn).toHaveBeenCalledTimes(1)
    expect(service.refresh).not.toHaveBeenCalled()
  })

  it('lets a newly opened tab request the current token without rotating it', async () => {
    const { hub, service } = await setup()
    const c = createAuthStore(service, undefined, undefined, hub.create())

    await vi.waitFor(() => expect(c.getState().getAccessToken()).toBe('initial'))
    expect(service.refresh).not.toHaveBeenCalled()
  })

  it('executes only one refresh for simultaneous requests from two tabs', async () => {
    const { a, b, hub, service, resetA, resetB } = await setup()
    const revisionA = a.getState().sessionRevision
    const revisionB = b.getState().sessionRevision

    const results = await Promise.all([
      a.getState().refreshSession(),
      b.getState().refreshSession(),
    ])

    expect(results).toEqual([true, true])
    expect(service.refresh).toHaveBeenCalledTimes(1)
    expect(hub.getMarker()?.version).toBe(2)
    expect(a.getState().getAccessToken()).toBe('renewed')
    expect(b.getState().getAccessToken()).toBe('renewed')
    expect(a.getState().sessionRevision).toBe(revisionA)
    expect(b.getState().sessionRevision).toBe(revisionB)
    expect(resetA).not.toHaveBeenCalled()
    expect(resetB).not.toHaveBeenCalled()
  })

  it('recovers a missed token broadcast by requesting the current snapshot', async () => {
    const { a, b, hub, service } = await setup()
    hub.dropNextSnapshot(2)

    expect(await Promise.all([
      a.getState().refreshSession(),
      b.getState().refreshSession(),
    ])).toEqual([true, true])

    expect(service.refresh).toHaveBeenCalledTimes(1)
    expect(b.getState().getAccessToken()).toBe('renewed')
  })

  it('does not refresh an unfinished rotation left by a closed tab', async () => {
    const { hub, coordinatorA, b, service } = await setup()
    const marker = hub.getMarker()!
    coordinatorA.setMarker({ ...marker, version: 0 })
    coordinatorA.dispose()

    expect(await b.getState().refreshSession()).toBe(false)
    expect(service.refresh).not.toHaveBeenCalled()
    expect(b.getState().session).toBeNull()
  })

  it('keeps the previous session after a confirmed invalid-credentials response', async () => {
    const { a, b, hub, service, resetA, resetB } = await setup()
    const marker = hub.getMarker()
    service.signIn.mockResolvedValueOnce({ ok: false, statusCode: 401, message: 'Rejected' })

    expect(await b.getState().signIn(credentials)).toBe(false)
    expect(hub.getMarker()).toEqual(marker)
    expect(a.getState().getAccessToken()).toBe('initial')
    expect(b.getState().getAccessToken()).toBe('initial')
    expect(resetA).not.toHaveBeenCalled()
    expect(resetB).not.toHaveBeenCalled()
  })

  it('invalidates both tabs after an ambiguous login response', async () => {
    const { a, b, hub, service } = await setup()
    service.signIn.mockResolvedValueOnce({ ok: false, statusCode: null, message: 'Network' })

    expect(await b.getState().signIn(credentials)).toBe(false)
    await vi.waitFor(() => expect(a.getState().session).toBeNull())
    expect(b.getState().session).toBeNull()
    expect(hub.getMarker()).toBeNull()
  })

  it('does not refresh the old account while another tab replaces it', async () => {
    const { a, b, service, hub } = await setup()
    const oldMarker = hub.getMarker()
    const login = deferred<AuthResult>()
    service.signIn.mockReturnValueOnce(login.promise)

    const loginPromise = b.getState().signIn({ ...credentials, email: 'other@example.com' })
    await vi.waitFor(() => expect(hub.getMarker()?.version).toBe(0))

    const refreshPromise = a.getState().refreshSession()
    login.resolve(success('user-2', 'new-account'))

    expect(await loginPromise).toBe(true)
    expect(await refreshPromise).toBe(false)
    expect(service.refresh).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(a.getState().user?.id).toBe('user-2'))
    expect(hub.getMarker()?.id).not.toBe(oldMarker?.id)
    expect(a.getState().getAccessToken()).toBe('new-account')
  })

  it('clears both tabs after an unauthorized refresh', async () => {
    const { a, b, hub, service } = await setup()
    service.refresh.mockResolvedValueOnce({ ok: false, statusCode: 401, message: 'Rejected' })

    expect(await a.getState().refreshSession()).toBe(false)
    await vi.waitFor(() => expect(b.getState().session).toBeNull())
    expect(a.getState().session).toBeNull()
    expect(hub.getMarker()).toBeNull()
  })

  it('prevents a second refresh after an ambiguous rotation failure', async () => {
    const { a, b, hub, service } = await setup()
    service.refresh.mockRejectedValueOnce(new Error('Connection lost'))

    expect(await Promise.all([
      a.getState().refreshSession(),
      b.getState().refreshSession(),
    ])).toEqual([false, false])

    expect(service.refresh).toHaveBeenCalledTimes(1)
    expect(hub.getMarker()).toBeNull()
    expect(a.getState().session).toBeNull()
    expect(b.getState().session).toBeNull()
  })

  it('serializes logout across two tabs and revokes the cookie only once', async () => {
    const { a, b, hub, service } = await setup()

    expect(await Promise.all([
      a.getState().signOut(),
      b.getState().signOut(),
    ])).toEqual([true, true])

    expect(service.logout).toHaveBeenCalledTimes(1)
    expect(hub.getMarker()).toBeNull()
    expect(a.getState().session).toBeNull()
    expect(b.getState().session).toBeNull()
  })

  it('never logs out a replacement account from a stale tab', async () => {
    const { a, b, service, drainA } = await setup()
    const drain = deferred<void>()
    drainA.mockReturnValueOnce(drain.promise)

    const logout = a.getState().signOut()
    await vi.waitFor(() => expect(drainA).toHaveBeenCalledTimes(1))

    service.signIn.mockResolvedValueOnce(success('user-2', 'new-account'))
    expect(await b.getState().signIn(credentials)).toBe(true)
    drain.resolve(undefined)

    expect(await logout).toBe(true)
    expect(service.logout).not.toHaveBeenCalled()
    expect(a.getState().session).toBeNull()
    expect(b.getState().getAccessToken()).toBe('new-account')
  })

  it('serializes registration and publishes its replacement session', async () => {
    const { a, b, hub, service } = await setup()
    const marker = hub.getMarker()

    expect(await b.getState().signUp({
      ...credentials,
      username: 'test',
      confirmPassword: credentials.password,
    })).toBe(true)

    await vi.waitFor(() => expect(a.getState().getAccessToken()).toBe('registered'))
    expect(service.signUp).toHaveBeenCalledTimes(1)
    expect(hub.getMarker()?.id).not.toBe(marker?.id)
    expect(hub.getMarker()?.version).toBe(1)
  })
})
