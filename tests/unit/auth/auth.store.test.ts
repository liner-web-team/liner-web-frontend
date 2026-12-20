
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

        store.getState().signOut()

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
            if (action === 'signOut') store.getState().signOut()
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

    it.each(['signOut', 'setUser', 'signIn'] as const)('ignores stale refresh after %s', async (action) => {
        let resolve!: (value: typeof success) => void
        const { store } = await setup(() => new Promise(r => { resolve = r }))
        const pending = store.getState().refreshSession()
        await Promise.resolve()
        if (action === 'signOut') store.getState().signOut()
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
