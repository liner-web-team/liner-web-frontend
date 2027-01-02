import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthPage } from '../../../src/pages/auth/AuthPage'
import { useAuthStore } from '../../../src/store/auth.store'
import { httpClient } from '../../../src/api/clients/http-client'
import { HttpError } from '../../../src/api/clients/http-error'

vi.mock('../../../src/services/auth/auth-session-coordinator', async (importOriginal) => {
  const original = await importOriginal<
    typeof import('../../../src/services/auth/auth-session-coordinator')
  >()

  const { createCoordinatorHub } = await import('../../helpers/auth-coordinator.fixture')

  return {
    ...original,
    createAuthSessionCoordinator: () => createCoordinatorHub().create(),
  }
})

function renderRegistration() {
  render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<AuthPage />} />
        <Route path="/" element={<div>Home page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

function fillForm(
  username = 'Alex_123',
  confirmPassword = 'Password123!',
) {
  fireEvent.change(screen.getByPlaceholderText('Enter username'), {
    target: { value: username },
  })

  fireEvent.change(screen.getByPlaceholderText('Enter email'), {
    target: { value: 'test@example.com' },
  })

  fireEvent.change(screen.getByPlaceholderText('Create password'), {
    target: { value: 'Password123!' },
  })

  fireEvent.change(screen.getByPlaceholderText('Confirm password'), {
    target: { value: confirmPassword },
  })

  fireEvent.click(screen.getByRole('button', {
    name: 'Create account',
    exact: true,
  }))
}

describe('Registration form', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    useAuthStore.getState().clearLocalSession()
  })

  it('blocks registration with an invalid username', () => {
    const post = vi.spyOn(httpClient, 'post')
      .mockRejectedValue(new Error('Unexpected request'))

    renderRegistration()
    fillForm('invalid username')

    expect(screen.getByPlaceholderText('Enter username'))
      .toHaveAttribute('aria-invalid', 'true')

    expect(post).not.toHaveBeenCalled()
  })

  it('blocks registration when passwords do not match', () => {
    const post = vi.spyOn(httpClient, 'post')
      .mockRejectedValue(new Error('Unexpected request'))

    renderRegistration()
    fillForm('Alex_123', 'DifferentPassword123!')

    expect(screen.getByText('Passwords do not match.'))
      .toBeInTheDocument()

    expect(post).not.toHaveBeenCalled()
  })

  it('registers, signs in and opens the home page', async () => {
    const post = vi.spyOn(httpClient, 'post')
      .mockResolvedValueOnce({
        data: { userId: 'user-1' },
      })
      .mockResolvedValueOnce({
        data: {
          user: { id: 'user-1' },
          accessToken: 'test-access-token',
          accessTokenExpiresAt: '2030-01-01T12:00:00.000Z',
        },
      })

    renderRegistration()
    fillForm()

    expect(await screen.findByText('Home page')).toBeInTheDocument()

    expect(post).toHaveBeenNthCalledWith(1, '/auth/register', {
      username: 'Alex_123',
      displayName: 'Alex_123',
      email: 'test@example.com',
      password: 'Password123!',
    })

    expect(post).toHaveBeenNthCalledWith(2, '/auth/login', {
      email: 'test@example.com',
      password: 'Password123!',
    }, {
      withCredentials: true,
    })

    expect(post).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['RATE_LIMITED', 'Too many requests'],
    ['SIGNUP_NETWORK_LIMITED', 'Registration is currently unavailable for this network'],
  ])('displays registration error %s without signing in', async (code, message) => {
    const post = vi.spyOn(httpClient, 'post')
      .mockRejectedValue(new HttpError(429, code, message))

    renderRegistration()
    fillForm()

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(post).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().user).toBeNull()
    expect(screen.queryByText('Home page')).not.toBeInTheDocument()
  })
})