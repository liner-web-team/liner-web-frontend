// Страница входа: уже вошедший пользователь сразу попадает на главную.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { AuthPage } from '../../../src/pages/auth/AuthPage'
import { useAuthStore } from '../../../src/store/auth.store'

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />
        <Route path="/" element={<div>Home page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AuthPage', () => {
  afterEach(() => {
    cleanup()
    useAuthStore.getState().clearLocalSession()
  })

  it('shows the sign-in form to signed-out users', () => {
    renderAt('/login')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it.each(['/login', '/register'])('sends signed-in users from %s to home', (path) => {
    useAuthStore.getState().setUser({ id: 'user-1' })
    renderAt(path)
    expect(screen.getByText('Home page')).toBeInTheDocument()
  })
})
