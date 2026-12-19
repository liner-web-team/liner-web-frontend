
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
