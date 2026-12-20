//Интеграционные тесты защищённых маршрутов и интерфейса Logout.

import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AccountMenu from '../../../src/components/layout/AccountMenu'
import { dependencies } from '../../../src/config/dependencies'
import ProtectedRoute from '../../../src/routes/ProtectedRoute'
import { useAuthStore } from '../../../src/store/auth.store'

function renderProtectedRoute() {
  render(
    <MemoryRouter initialEntries={['/library']}>
      <Routes>
        <Route path="/login" element={<div>Sign in page</div>} />

        <Route element={<ProtectedRoute />}>
          <Route
            path="/library"
            element={<><AccountMenu /><div>Music library</div></>}
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

function authenticate() {
  useAuthStore.getState().setUser({
    id: 'user-1',
    name: 'Test User',
    email: 'test@example.com',
  })
}

//Открывает меню аккаунта и запускает Logout.
async function clickSignOut(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Account menu' }))
  await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    useAuthStore.getState().clearLocalSession()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    useAuthStore.getState().clearLocalSession()
  })

  it('redirects unauthenticated users to login', () => {
    renderProtectedRoute()

    expect(screen.getByText('Sign in page')).toBeInTheDocument()
    expect(screen.queryByText('Music library')).not.toBeInTheDocument()
  })

  it('allows authenticated users to access protected pages', () => {
    authenticate()
    renderProtectedRoute()

    expect(screen.getByText('Music library')).toBeInTheDocument()
    expect(screen.queryByText('Sign in page')).not.toBeInTheDocument()
  })

  it('hides protected content and waits for server logout before redirecting', async () => {
    let finish!: () => void
    const response = new Promise<void>((resolve) => { finish = resolve })
    const logout = vi.spyOn(dependencies.authService, 'logout').mockReturnValue(response)
    const user = userEvent.setup()
    authenticate()
    renderProtectedRoute()

    try {
      await clickSignOut(user)

      expect(await screen.findByRole('status')).toHaveTextContent('Signing out')
      expect(screen.queryByText('Music library')).not.toBeInTheDocument()
      expect(screen.queryByText('Sign in page')).not.toBeInTheDocument()
      expect(useAuthStore.getState().user?.id).toBe('user-1')
      expect(logout).toHaveBeenCalledTimes(1)
    } finally {
      //Завершает запрос даже при падении промежуточной проверки.
      await act(async () => {
        finish()
        await useAuthStore.getState().signOut()
      })
    }

    expect(await screen.findByText('Sign in page')).toBeInTheDocument()
    expect(useAuthStore.getState().user).toBeNull()
    expect(logout).toHaveBeenCalledTimes(1)
  })

  it('shows a retry action on logout failure and redirects after success', async () => {
    const logout = vi.spyOn(dependencies.authService, 'logout')
      .mockRejectedValueOnce(new Error('Network'))
      .mockResolvedValueOnce(undefined)

    const user = userEvent.setup()
    authenticate()
    renderProtectedRoute()

    await clickSignOut(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to sign out')
    expect(screen.queryByText('Sign in page')).not.toBeInTheDocument()
    expect(screen.queryByText('Music library')).not.toBeInTheDocument()
    expect(useAuthStore.getState().user?.id).toBe('user-1')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Sign in page')).toBeInTheDocument()
    expect(useAuthStore.getState().user).toBeNull()
    expect(logout).toHaveBeenCalledTimes(2)
  })
})
