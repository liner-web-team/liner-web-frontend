
// Unit-тесты валидации форм авторизации Liner Web Frontend.
import { describe, expect, it } from 'vitest'
import {
  hasErrors,
  validateEmail,
  validatePassword,
  validateSignIn,
  validateSignUp,
} from '../../../src/components/auth/validation'

describe('Auth validation', () => {
  it('accepts a valid email', () => {
    expect(validateEmail('user@example.com')).toBeUndefined()
  })

  it('rejects an invalid email', () => {
    expect(validateEmail('invalid-email')).toBe('Enter a valid email address.')
  })

  it('rejects a password shorter than 8 characters', () => {
    expect(validatePassword('1234567')).toBe(
      'Password must be at least 8 characters.',
    )
  })

  it('validates required sign-in fields', () => {
    expect(validateSignIn({ email: '', password: '' })).toEqual({
      email: 'Email is required.',
      password: 'Password is required.',
    })
  })

  it('rejects mismatched registration passwords', () => {
    const errors = validateSignUp({
      username: 'test_user',
      email: 'user@example.com',
      password: 'password123',
      confirmPassword: 'different123',
    })

    expect(errors.confirmPassword).toBe('Passwords do not match.')
  })

  it('accepts valid registration data', () => {
    const errors = validateSignUp({
      username: 'test_user',
      email: 'user@example.com',
      password: 'password123',
      confirmPassword: 'password123',
    })

    expect(hasErrors(errors)).toBe(false)
  })

  it('rejects an empty username', () => {
    const errors = validateSignUp({
      username: '',
      email: 'user@example.com',
      password: 'password123',
      confirmPassword: 'password123',
    })

    expect(errors.username).toBe('Username is required.')
  })

  it.each([
    'ab',
    'a'.repeat(31),
    'test-user',
    'test user',
    'Олексій',
  ])('rejects invalid username: %s', (username) => {
    const errors = validateSignUp({
      username,
      email: 'user@example.com',
      password: 'password123',
      confirmPassword: 'password123',
    })

    expect(errors.username).toBeDefined()
  })

  it.each([
    'abc',
    'a'.repeat(30),
    'Alex_123',
    '  Alex_123  ',
  ])('accepts valid username: %s', (username) => {
    const errors = validateSignUp({
      username,
      email: 'user@example.com',
      password: 'password123',
      confirmPassword: 'password123',
    })

    expect(hasErrors(errors)).toBe(false)
  })

  it('rejects a password longer than 256 characters', () => {
    const password = 'a'.repeat(257)

    const errors = validateSignUp({
      username: 'test_user',
      email: 'user@example.com',
      password,
      confirmPassword: password,
    })

    expect(errors.password).toBeDefined()
  })

  it('accepts a password of exactly 256 characters', () => {
    const password = 'a'.repeat(256)

    const errors = validateSignUp({
      username: 'test_user',
      email: 'user@example.com',
      password,
      confirmPassword: password,
    })

    expect(hasErrors(errors)).toBe(false)
  })

  it('rejects an email longer than 254 characters', () => {
    const errors = validateSignUp({
      username: 'test_user',
      email: 'a'.repeat(250) + '@example.com',
      password: 'password123',
      confirmPassword: 'password123',
    })

    expect(errors.email).toBeDefined()
  })

})
