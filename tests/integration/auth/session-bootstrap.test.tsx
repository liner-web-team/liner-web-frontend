//Проверяет маршрутизацию до и после восстановления браузерной сессии.

import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SessionBootstrap from '../../../src/components/auth/SessionBootstrap'
import ProtectedRoute from '../../../src/routes/ProtectedRoute'
import { dependencies } from '../../../src/config/dependencies'
import { useAuthStore } from '../../../src/store/auth.store'
import type { AuthResult } from '../../../src/types/auth'

const fixture = vi.hoisted(() => ({
  setMarker: null as ((marker: { id: string; version: number }) => void) | null,
}))

vi.mock('../../../src/services/auth/auth-session-coordinator', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/services/auth/auth-session-coordinator')>()
  const { createCoordinatorHub } = await import('../../helpers/auth-coordinator.fixture')
  return {
    ...original,
    createAuthSessionCoordinator: () => {
      const coordinator = createCoordinatorHub().create()
      fixture.setMarker = coordinator.setMarker
      return coordinator
    },
  }
})

function CurrentPage() {
  return <div>Page: {useLocation().pathname}</div>
}

function renderApp() {
  render(
    <SessionBootstrap>
      <MemoryRouter initialEntries={['/library']}>
        <Routes>
          <Route path="/login" element={<div>Sign in page</div>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/library" element={<CurrentPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </SessionBootstrap>,
  )
}

beforeEach(() => {
  fixture.setMarker!({ id: crypto.randomUUID(), version: 1 })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  useAuthStore.getState().clearLocalSession()
})

describe('Session bootstrap', () => {
  it('does not redirect a protected page while restoring and preserves the current URL', async () => {
    let complete!: (result: AuthResult) => void
    const response = new Promise<AuthResult>((resolve) => { complete = resolve })
    vi.spyOn(dependencies.authService, 'refresh').mockReturnValueOnce(response)
    const restoration = useAuthStore.getState().restoreSession()
    renderApp()

    expect(screen.getByRole('status')).toHaveTextContent('Restoring session')
    expect(screen.queryByText('Sign in page')).not.toBeInTheDocument()
    expect(screen.queryByText('Page: /library')).not.toBeInTheDocument()

    await act(async () => {
      complete({
        ok: true,
        user: { id: 'user-1' },
        session: { accessToken: 'renewed', accessTokenExpiresAt: '2030-01-01T00:00:00.000Z' },
      })
      expect(await restoration).toBe(true)
    })

    expect(screen.getByText('Page: /library')).toBeInTheDocument()
    expect(screen.queryByText('Sign in page')).not.toBeInTheDocument()
  })

  it('opens login after restoration has completed without a session', async () => {
    vi.spyOn(dependencies.authService, 'refresh').mockResolvedValueOnce({
      ok: false,
      statusCode: 401,
      message: 'Expired session',
    })
    const restoration = useAuthStore.getState().restoreSession()
    renderApp()
    expect(screen.getByRole('status')).toHaveTextContent('Restoring session')
    expect(screen.queryByText('Sign in page')).not.toBeInTheDocument()

    await act(async () => { expect(await restoration).toBe(false) })
    expect(screen.getByText('Sign in page')).toBeInTheDocument()
  })
})
