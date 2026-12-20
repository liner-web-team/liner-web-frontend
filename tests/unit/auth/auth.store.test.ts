
// Unit-тесты состояния авторизации Liner Web Frontend.
import { describe, expect, it, vi } from 'vitest'
import { createAuthStore } from '../../../src/store/auth.store'
import type { IAuthService } from '../../../src/interfaces/auth-service.interface'

const testUser = {
    id: 'user-1',
    name: 'Test User',
    email: 'test@example.com',
}

const testSession = {
    accessToken: 'test-access-token',
    accessTokenExpiresAt: '2030-01-01T12:00:00.000Z',
}

const defaultService: IAuthService = {
    signIn: async () => ({ ok: false, message: 'Not configured' }),
    signUp: async () => ({ ok: false, message: 'Not configured' }),
    refresh: async () => ({ ok: false, message: 'Not configured' }),
    logout: async () => undefined,
}

describe('Auth Store', () => {
    it('starts without an authenticated user', () => {
        const store = createAuthStore(defaultService)

        expect(store.getState().user).toBeNull()
        expect(store.getState().status).toBe('idle')
    })

    it('saves the user after successful sign-in', async () => {
        const store = createAuthStore({
            ...defaultService,
            signIn: async () => ({ ok: true, user: testUser, session: testSession }),
        })

        const result = await store.getState().signIn({
            email: 'test@example.com',
            password: 'password123',
        })

        expect(result).toBe(true)
        expect(store.getState().user).toEqual(testUser)
        expect(store.getState().session).toEqual(testSession)
        expect(store.getState().status).toBe('success')
    })

    it('does not authenticate a user when sign-in fails', async () => {
        const store = createAuthStore({
            ...defaultService,
            signIn: async () => ({
                ok: false,
                message: 'Invalid credentials',
            }),
        })

        const result = await store.getState().signIn({
            email: 'test@example.com',
            password: 'wrongpassword',
        })

        expect(result).toBe(false)
        expect(store.getState().user).toBeNull()
        expect(store.getState().status).toBe('error')
        expect(store.getState().message).toBe('Invalid credentials')
    })

    it('clears the user after sign-out', async () => {
        const store = createAuthStore({
            ...defaultService,
            signIn: async () => ({ ok: true, user: testUser, session: testSession }),
        })

        await store.getState().signIn({
            email: 'test@example.com',
            password: 'password123',
        })

        expect(await store.getState().signOut()).toBe(true)

        expect(store.getState().user).toBeNull()
        expect(store.getState().status).toBe('idle')
    })

    it('saves the user after successful sign-up', async () => {
        const store = createAuthStore({
            ...defaultService,
            signUp: async () => ({ ok: true, user: testUser, session: testSession }),
        })

        const result = await store.getState().signUp({
            username: 'Test User',
            email: 'test@example.com',
            password: 'password123',
            confirmPassword: 'password123',
        })

        expect(result).toBe(true)
        expect(store.getState().user).toEqual(testUser)
        expect(store.getState().session).toEqual(testSession)
        expect(store.getState().status).toBe('success')
    })

    it('does not authenticate a user when sign-up fails', async () => {
        const store = createAuthStore({
            ...defaultService,
            signUp: async () => ({
                ok: false,
                message: 'Email already registered',
            }),
        })

        const result = await store.getState().signUp({
            username: 'Test User',
            email: 'test@example.com',
            password: 'password123',
            confirmPassword: 'password123',
        })

        expect(result).toBe(false)
        expect(store.getState().user).toBeNull()
        expect(store.getState().status).toBe('error')
        expect(store.getState().message).toBe('Email already registered')
    })

    const credentials = { email: testUser.email, password: 'password123' }
    const registration = { ...credentials, username: testUser.name, confirmPassword: credentials.password }
    const secondUser = { ...testUser, id: 'user-2', email: 'second@example.com' }
    const secondSession = { ...testSession, accessToken: 'second-token' }

    // Проверяет доступность прежнего токена при завершении воспроизведения.
    it.each(['signOut', 'setUser', 'signIn', 'signUp'] as const)(
        'resets playback before replacing authorization via %s', async (action) => {
            const reset = vi.fn()
            const signIn = vi.fn<IAuthService['signIn']>()
                .mockResolvedValueOnce({ ok: true, user: testUser, session: testSession })
                .mockResolvedValue({ ok: true, user: secondUser, session: secondSession })
            const store = createAuthStore({ ...defaultService, signIn,
                signUp: async () => ({ ok: true, user: secondUser, session: secondSession }),
            }, reset)
            await store.getState().signIn(credentials)
            reset.mockClear()
            reset.mockImplementation(() => {
                expect(store.getState().user).toEqual(testUser)
                expect(store.getState().session).toEqual(testSession)
            })
            if (action === 'signOut') expect(await store.getState().signOut()).toBe(true)
            if (action === 'setUser') store.getState().setUser(secondUser)
            if (action === 'signIn') expect(await store.getState().signIn(credentials)).toBe(true)
            if (action === 'signUp') expect(await store.getState().signUp(registration)).toBe(true)
            expect(reset).toHaveBeenCalledTimes(1)
            expect(store.getState().session).toEqual(
                action === 'signIn' || action === 'signUp' ? secondSession : null,
            )
        },
    )

    // Не сбрасывает воспроизведение при неудачной авторизации.
    it.each(['signIn', 'signUp'] as const)('preserves playback on failed %s', async (action) => {
        const reset = vi.fn()
        const signIn = vi.fn<IAuthService['signIn']>()
            .mockResolvedValueOnce({ ok: true, user: testUser, session: testSession })
            .mockResolvedValue({ ok: false, message: 'Rejected' })
        const store = createAuthStore({ ...defaultService, signIn }, reset)
        await store.getState().signIn(credentials)
        reset.mockClear()
        const result = action === 'signIn'
            ? await store.getState().signIn(credentials)
            : await store.getState().signUp(registration)
        expect(result).toBe(false)
        expect(reset).not.toHaveBeenCalled()
        expect(store.getState().session).toEqual(testSession)
    })
})

//Проверяет обновление сессии и защиту от конкурентных запросов.
describe('Auth Store refresh', () => {
    const credentials = { email: testUser.email, password: 'password123' }
    const renewed = { ...testSession, accessToken: 'renewed-token' }
    const success = { ok: true, user: testUser, session: renewed } as const

    //Создаёт авторизованное хранилище с управляемым Refresh.
    async function setup(refresh: IAuthService['refresh']) {
        const reset = vi.fn()
        const store = createAuthStore({ ...defaultService, refresh,
            signIn: async () => ({ ok: true, user: testUser, session: testSession }),
        }, reset)
        await store.getState().signIn(credentials)
        reset.mockClear()
        return { store, reset }
    }

    it('updates tokens without resetting playback or revision', async () => {
        const { store, reset } = await setup(async () => success)
        const revision = store.getState().sessionRevision
        expect(await store.getState().refreshSession()).toBe(true)
        expect(store.getState().session).toEqual(renewed)
        expect(store.getState().sessionRevision).toBe(revision)
        expect(reset).not.toHaveBeenCalled()
    })

    it('does not refresh without a session', async () => {
        const refresh = vi.fn(async () => success)
        const store = createAuthStore({ ...defaultService, refresh })
        expect(await store.getState().refreshSession()).toBe(false)
        expect(refresh).not.toHaveBeenCalled()
    })

    it('shares one refresh across concurrent callers', async () => {
        const refresh = vi.fn(async () => success)
        const { store } = await setup(refresh)
        expect(await Promise.all(Array.from({ length: 5 }, () => store.getState().refreshSession()))).toEqual(Array(5).fill(true))
        expect(refresh).toHaveBeenCalledTimes(1)
        await store.getState().refreshSession()
        expect(refresh).toHaveBeenCalledTimes(2)
    })

    it('signs out on refresh 401', async () => {
        const { store, reset } = await setup(async () => ({ ok: false, message: 'Rejected', statusCode: 401 }))
        expect(await store.getState().refreshSession()).toBe(false)
        expect(store.getState().user).toBeNull()
        expect(store.getState().session).toBeNull()
        expect(reset).toHaveBeenCalledTimes(1)
    })

    it.each([500, 503, null])('preserves session on temporary failure %s', async (statusCode) => {
        const { store, reset } = await setup(async () => ({ ok: false, message: 'Unavailable', statusCode }))
        expect(await store.getState().refreshSession()).toBe(false)
        expect(store.getState().session).toEqual(testSession)
        expect(reset).not.toHaveBeenCalled()
    })

    it('preserves session when refresh throws', async () => {
        const { store, reset } = await setup(async () => { throw new Error('Network') })
        expect(await store.getState().refreshSession()).toBe(false)
        expect(store.getState().session).toEqual(testSession)
        expect(reset).not.toHaveBeenCalled()
    })

    it.each(['clearLocalSession', 'setUser', 'signIn'] as const)('ignores stale refresh after %s', async (action) => {
        let resolve!: (value: typeof success) => void
        const { store } = await setup(() => new Promise(r => { resolve = r }))
        const pending = store.getState().refreshSession()
        await Promise.resolve()
        if (action === 'clearLocalSession') store.getState().clearLocalSession()
        if (action === 'setUser') store.getState().setUser({ id: 'other' })
        if (action === 'signIn') await store.getState().signIn(credentials)
        const state = store.getState()
        resolve(success)
        expect(await pending).toBe(false)
        expect(store.getState().user).toEqual(state.user)
        expect(store.getState().session).toEqual(state.session)
    })

    it('rejects refresh belonging to another user', async () => {
        const { store } = await setup(async () => ({ ...success, user: { id: 'other' } }))
        expect(await store.getState().refreshSession()).toBe(false)
        expect(store.getState().session).toBeNull()
    })
})

//Проверяет последовательность безопасного завершения сессии.
describe('Auth Store logout', () => {
    const credentials = { email: testUser.email, password: 'password123' }
    const registration = { ...credentials, username: testUser.name, confirmPassword: credentials.password }
    const renewed = { ...testSession, accessToken: 'renewed-token' }
    const success = { ok: true, user: testUser, session: renewed } as const

    //Позволяет управлять моментом завершения асинхронной операции.
    function deferred<T>() {
        let resolve!: (value: T) => void
        const promise = new Promise<T>(done => { resolve = done })
        return { promise, resolve }
    }

    async function setup() {
        const logout = vi.fn<IAuthService['logout']>().mockResolvedValue(undefined)
        const refresh = vi.fn<IAuthService['refresh']>().mockResolvedValue(success)
        const signIn = vi.fn<IAuthService['signIn']>().mockResolvedValue({
            ok: true, user: testUser, session: testSession,
        })
        const signUp = vi.fn<IAuthService['signUp']>().mockResolvedValue({
            ok: true, user: { id: 'other' }, session: renewed,
        })
        const reset = vi.fn<() => void>()
        const drain = vi.fn<(revision: number) => Promise<void>>().mockResolvedValue(undefined)
        const store = createAuthStore({ ...defaultService, logout, refresh, signIn, signUp }, reset, drain)
        await store.getState().signIn(credentials)
        reset.mockClear()
        signIn.mockClear()
        return { store, logout, refresh, signIn, signUp, reset, drain }
    }

    it('preserves the token until playback events and server logout finish', async () => {
        const { store, logout, reset, drain } = await setup()
        const revision = store.getState().sessionRevision
        const events = deferred<void>()
        const server = deferred<void>()
        drain.mockReturnValue(events.promise)
        logout.mockReturnValue(server.promise)

        const pending = store.getState().signOut()
        expect(store.getState().isSigningOut).toBe(true)
        await Promise.resolve()
        expect(reset).toHaveBeenCalledTimes(1)
        expect(drain).toHaveBeenCalledWith(revision)
        expect(reset.mock.invocationCallOrder[0]).toBeLessThan(drain.mock.invocationCallOrder[0]!)
        expect(logout).not.toHaveBeenCalled()
        expect(store.getState().session).toEqual(testSession)
        expect(store.getState().sessionRevision).toBe(revision)

        events.resolve(undefined)
        await vi.waitFor(() => expect(logout).toHaveBeenCalledTimes(1))
        expect(store.getState().user).toEqual(testUser)
        expect(store.getState().session).toEqual(testSession)
        server.resolve(undefined)

        expect(await pending).toBe(true)
        expect(store.getState().user).toBeNull()
        expect(store.getState().session).toBeNull()
        expect(store.getState().sessionRevision).toBe(revision + 1)
        expect(store.getState().isSigningOut).toBe(false)
        expect(store.getState().signOutError).toBeNull()
    })

    it('shares one logout and rejects account changes while waiting', async () => {
        const { store, logout, signIn, signUp, reset } = await setup()
        const server = deferred<void>()
        logout.mockReturnValue(server.promise)

        const first = store.getState().signOut()
        const second = store.getState().signOut()
        expect(first === second).toBe(true)
        expect(await store.getState().signIn(credentials)).toBe(false)
        expect(await store.getState().signUp(registration)).toBe(false)
        store.getState().setUser({ id: 'other' })
        store.getState().clearLocalSession()
        expect(store.getState().user).toEqual(testUser)
        expect(signIn).not.toHaveBeenCalled()
        expect(signUp).not.toHaveBeenCalled()

        server.resolve(undefined)
        expect(await Promise.all([first, second])).toEqual([true, true])
        expect(logout).toHaveBeenCalledTimes(1)
        expect(reset).toHaveBeenCalledTimes(1)
    })

    it('keeps the session after failed logout and allows retry', async () => {
        const { store, logout } = await setup()
        const revision = store.getState().sessionRevision
        logout.mockRejectedValueOnce(new Error('Network'))

        expect(await store.getState().signOut()).toBe(false)
        expect(store.getState().user).toEqual(testUser)
        expect(store.getState().session).toEqual(testSession)
        expect(store.getState().sessionRevision).toBe(revision)
        expect(store.getState().isSigningOut).toBe(false)
        expect(store.getState().signOutError).toBeTruthy()

        expect(await store.getState().signOut()).toBe(true)
        expect(logout).toHaveBeenCalledTimes(2)
        expect(store.getState().session).toBeNull()
        expect(store.getState().signOutError).toBeNull()
    })

    it('waits for an existing refresh before logout and blocks a new refresh', async () => {
        const { store, logout, refresh } = await setup()
        const rotation = deferred<Awaited<ReturnType<IAuthService['refresh']>>>()
        const server = deferred<void>()
        refresh.mockReturnValue(rotation.promise)
        logout.mockReturnValue(server.promise)
        const pendingRefresh = store.getState().refreshSession()
        await Promise.resolve()
        expect(refresh).toHaveBeenCalledTimes(1)

        const pendingLogout = store.getState().signOut()
        await Promise.resolve()
        await Promise.resolve()
        expect(logout).not.toHaveBeenCalled()

        rotation.resolve(success)
        expect(await pendingRefresh).toBe(true)
        await vi.waitFor(() => expect(logout).toHaveBeenCalledTimes(1))
        expect(store.getState().session).toEqual(renewed)
        expect(await store.getState().refreshSession()).toBe(false)
        expect(refresh).toHaveBeenCalledTimes(1)

        server.resolve(undefined)
        expect(await pendingLogout).toBe(true)
        expect(store.getState().session).toBeNull()
    })

    it('allows refresh for final playback events before server logout', async () => {
        const { store, refresh, logout, drain } = await setup()
        const events = deferred<void>()
        drain.mockReturnValue(events.promise)
        const pending = store.getState().signOut()
        await Promise.resolve()

        expect(await store.getState().refreshSession()).toBe(true)
        expect(refresh).toHaveBeenCalledTimes(1)
        expect(store.getState().session).toEqual(renewed)
        expect(logout).not.toHaveBeenCalled()

        events.resolve(undefined)
        expect(await pending).toBe(true)
        expect(store.getState().session).toBeNull()
    })

    it('does not clear the session early when refresh fails during logout', async () => {
        const { store, logout, refresh, drain, reset } = await setup()
        const events = deferred<void>()
        drain.mockReturnValue(events.promise)
        refresh.mockResolvedValue({ ok: false, statusCode: 401, message: 'Rejected' })

        const pending = store.getState().signOut()
        await Promise.resolve()
        expect(await store.getState().refreshSession()).toBe(false)
        expect(store.getState().session).toEqual(testSession)
        expect(logout).not.toHaveBeenCalled()
        expect(reset).toHaveBeenCalledTimes(1)

        events.resolve(undefined)
        expect(await pending).toBe(true)
        expect(logout).toHaveBeenCalledTimes(1)
        expect(store.getState().session).toBeNull()
    })

    it('clears local state without calling the logout endpoint', async () => {
        const { store, logout, drain, reset } = await setup()
        store.getState().clearLocalSession()

        expect(store.getState().user).toBeNull()
        expect(store.getState().session).toBeNull()
        expect(reset).toHaveBeenCalledTimes(1)
        expect(logout).not.toHaveBeenCalled()
        expect(drain).not.toHaveBeenCalled()
    })

    it('clears local state on unauthorized refresh without server logout', async () => {
        const { store, refresh, logout } = await setup()
        refresh.mockResolvedValue({ ok: false, statusCode: 401, message: 'Rejected' })

        expect(await store.getState().refreshSession()).toBe(false)
        expect(store.getState().session).toBeNull()
        expect(logout).not.toHaveBeenCalled()
    })
})
