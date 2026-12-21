//Проверяет использование браузерных API координатором авторизации.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createAuthSessionCoordinator,
  isSameSessionMarker,
} from '../../../src/services/auth/auth-session-coordinator'

import type {
  AuthSessionCoordinator,
  AuthSessionMessage,
} from '../../../src/services/auth/auth-session-coordinator'

const storageKey = 'liner.auth.session-marker'
const marker = { id: 'browser-session', version: 1 }

class TestChannel extends EventTarget {
  static instances = new Set<TestChannel>()

  readonly name: string

  constructor(name: string) {
    super()
    this.name = name
    TestChannel.instances.add(this)
  }

  postMessage(data: unknown): void {
    for (const other of TestChannel.instances) {
      if (other !== this && other.name === this.name) {
        other.dispatchEvent(new MessageEvent('message', { data }))
      }
    }
  }

  close(): void {
    TestChannel.instances.delete(this)
  }
}

const activeCoordinators: AuthSessionCoordinator[] = []
const subscriptions: (() => void)[] = []

function create() {
  const coordinator = createAuthSessionCoordinator()
  activeCoordinators.push(coordinator)
  return coordinator
}

const locks = {
  request: vi.fn(async (_name: string, _options: object, callback: () => Promise<unknown>) => {
    return callback()
  }),
}

const locksDescriptor = Object.getOwnPropertyDescriptor(navigator, 'locks')

function setLocks(value: unknown): void {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value,
  })
}

const snapshot: AuthSessionMessage = {
  type: 'session',
  marker,
  userId: 'user-id',
  session: {
    accessToken: 'access-token',
    accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
  },
}

describe('Auth session coordinator', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('BroadcastChannel', TestChannel)
    setLocks(locks)
    locks.request.mockClear()
  })

  afterEach(() => {
    for (const unsubscribe of subscriptions.splice(0)) unsubscribe()
    for (const coordinator of activeCoordinators.splice(0)) coordinator.dispose()
    TestChannel.instances.clear()
    localStorage.clear()

    if (locksDescriptor) {
      Object.defineProperty(navigator, 'locks', locksDescriptor)
    } else {
      Reflect.deleteProperty(navigator, 'locks')
    }

    vi.unstubAllGlobals()
  })

  it('stores only the non-secret browser session marker', () => {
    const coordinator = create()
    coordinator.setMarker(marker)

    expect(coordinator.getMarker()).toEqual(marker)
    expect(localStorage.length).toBe(1)
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual(marker)

    coordinator.publish(snapshot)
    expect(localStorage.getItem(storageKey)).not.toContain('access-token')

    coordinator.setMarker(null)
    expect(coordinator.getMarker()).toBeNull()
  })

  it('uses the same exclusive lock name for auth operations', async () => {
    const coordinator = create()
    const operation = vi.fn(async () => 'completed')

    expect(await coordinator.runExclusive(operation)).toBe('completed')
    expect(locks.request).toHaveBeenCalledWith(
      'liner.auth.cookie', { mode: 'exclusive' }, expect.any(Function),
    )
    expect(operation).toHaveBeenCalledTimes(1)
  })

  it('does not execute auth mutations or open a channel when Web Locks are unavailable', async () => {
    setLocks(undefined)
    const coordinator = create()
    const operation = vi.fn(async () => undefined)

    await expect(coordinator.runExclusive(operation)).rejects.toThrow('coordination is unavailable')
    expect(() => coordinator.subscribe(vi.fn(), vi.fn())).toThrow('coordination is unavailable')
    expect(operation).not.toHaveBeenCalled()
    expect(TestChannel.instances.size).toBe(0)
  })

  it('does not execute auth mutations when BroadcastChannel is unavailable', async () => {
    vi.stubGlobal('BroadcastChannel', undefined)
    const coordinator = create()
    const operation = vi.fn(async () => undefined)

    await expect(coordinator.runExclusive(operation)).rejects.toThrow('coordination is unavailable')
    expect(operation).not.toHaveBeenCalled()
  })

  it('rejects invalid stored markers instead of proceeding with a mutation', async () => {
    localStorage.setItem(storageKey, JSON.stringify({ id: 'invalid', version: -1 }))
    const coordinator = create()
    const operation = vi.fn(async () => undefined)

    await expect(coordinator.runExclusive(operation)).rejects.toThrow('Invalid auth session marker')
    expect(operation).not.toHaveBeenCalled()
  })

  it('forwards only messages belonging to the current session version', () => {
    const sender = create()
    const receiver = create()
    const onMessage = vi.fn()
    subscriptions.push(receiver.subscribe(onMessage, vi.fn()))

    sender.setMarker(marker)
    sender.publish(snapshot)
    expect(onMessage).toHaveBeenCalledExactlyOnceWith(snapshot)

    const old = { ...marker, version: 0 }
    const rawChannel = new TestChannel('liner.auth.session')
    rawChannel.postMessage({ ...snapshot, marker: old })
    rawChannel.postMessage({ type: 'session', marker, session: { accessToken: 'bad' } })
    rawChannel.postMessage({ type: 'unknown', marker })
    expect(onMessage).toHaveBeenCalledTimes(1)

    sender.setMarker({ ...marker, version: 2 })
    sender.publish(snapshot)
    expect(onMessage).toHaveBeenCalledTimes(1)
    rawChannel.close()
  })

  it('notifies subscribers about shared marker changes and logout', () => {
    const coordinator = create()
    const onMarker = vi.fn()
    const unsubscribe = coordinator.subscribe(vi.fn(), onMarker)
    subscriptions.push(unsubscribe)

    coordinator.setMarker(marker)
    window.dispatchEvent(new StorageEvent('storage', { key: storageKey, storageArea: localStorage }))
    expect(onMarker).toHaveBeenLastCalledWith(marker)

    coordinator.setMarker(null)
    window.dispatchEvent(new StorageEvent('storage', { key: storageKey, storageArea: localStorage }))
    expect(onMarker).toHaveBeenLastCalledWith(null)

    unsubscribe()
    window.dispatchEvent(new StorageEvent('storage', { key: storageKey, storageArea: localStorage }))
    expect(onMarker).toHaveBeenCalledTimes(2)
  })

  it('compares both the session generation and version', () => {
    expect(isSameSessionMarker(marker, { ...marker })).toBe(true)
    expect(isSameSessionMarker(marker, { ...marker, version: 2 })).toBe(false)
    expect(isSameSessionMarker(marker, { ...marker, id: 'other' })).toBe(false)
    expect(isSameSessionMarker(null, null)).toBe(false)
  })
})
