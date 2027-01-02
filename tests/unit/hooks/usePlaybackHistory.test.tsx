import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { usePlaybackHistory } from '../../../src/hooks/usePlaybackHistory'
import { useAuthStore } from '../../../src/store/auth.store'
import { dependencies } from '../../../src/config/dependencies'
import { HttpError } from '../../../src/api/clients/http-error'
import type {
  PlaybackHistoryItem,
  PlaybackHistoryResponse,
} from '../../../src/types/playback-api'

let client: QueryClient

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      {children}
    </QueryClientProvider>
  )
}

function createItem(id: string): PlaybackHistoryItem {
  return {
    id,
    playbackSessionId: `playback-${id}`,
    listeningSessionId: `listening-${id}`,
    track: {
      id: 'sc:123',
      title: 'Test Track',
      artists: [{ name: 'Test Artist' }],
    },
    playedDurationMs: 60000,
    completionRate: 0.5,
    completed: false,
    skipped: false,
    loopCount: 0,
    hasSeekBackward: false,
    listenedAt: '2027-01-02T09:00:00.000Z',
  }
}

describe('usePlaybackHistory', () => {
  beforeEach(() => {
    useAuthStore.getState().clearLocalSession()

    client = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          gcTime: Infinity,
        },
      },
    })
  })

  afterEach(() => {
    cleanup()
    client.clear()
    vi.restoreAllMocks()
    useAuthStore.getState().clearLocalSession()
  })

  it('does not request history without authentication', () => {
    const getHistory = vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockResolvedValue({ items: [], nextCursor: null })

    const { result } = renderHook(() => usePlaybackHistory(), {
      wrapper: Wrapper,
    })

    expect(result.current.items).toEqual([])
    expect(result.current.fetchStatus).toBe('idle')
    expect(getHistory).not.toHaveBeenCalled()
  })

  it('loads history and the next page', async () => {
    useAuthStore.getState().setUser({ id: 'user-1' })

    const first = createItem('first')
    const second = createItem('second')
    const cursor = 'a0000000-0000-4000-8000-000000000001'

    const getHistory = vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockResolvedValueOnce({ items: [first], nextCursor: cursor })
      .mockResolvedValueOnce({ items: [second], nextCursor: null })

    const { result } = renderHook(() => usePlaybackHistory(), {
      wrapper: Wrapper,
    })

    await waitFor(() => {
      expect(result.current.items).toEqual([first])
    })

    expect(result.current.hasNextPage).toBe(true)

    await act(async () => {
      await result.current.fetchNextPage()
    })

    await waitFor(() => {
      expect(result.current.items).toEqual([first, second])
    })

    expect(result.current.hasNextPage).toBe(false)

    expect(getHistory).toHaveBeenNthCalledWith(
      1, { limit: 30 }, expect.anything(),
    )

    expect(getHistory).toHaveBeenNthCalledWith(
      2, { limit: 30, cursor }, expect.anything(),
    )
  })

  it('handles server errors', async () => {
    useAuthStore.getState().setUser({ id: 'user-1' })

    const error = new HttpError(500, 'INTERNAL_SERVER_ERROR', 'Server error')

    vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockRejectedValueOnce(error)

    const { result } = renderHook(() => usePlaybackHistory(), {
      wrapper: Wrapper,
    })

    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })

    expect(result.current.error).toBe(error)
    expect(result.current.items).toEqual([])
  })

  it('does not display cached history after account switching', async () => {
    useAuthStore.getState().setUser({ id: 'user-1' })

    const first = createItem('user-1-item')
    const second = createItem('user-2-item')

    let resolveSecond!: (response: PlaybackHistoryResponse) => void

    const secondResponse = new Promise<PlaybackHistoryResponse>((resolve) => {
      resolveSecond = resolve
    })

    vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockResolvedValueOnce({ items: [first], nextCursor: null })
      .mockReturnValueOnce(secondResponse)

    const { result } = renderHook(() => usePlaybackHistory(), {
      wrapper: Wrapper,
    })

    await waitFor(() => {
      expect(result.current.items).toEqual([first])
    })

    act(() => {
      useAuthStore.getState().setUser({ id: 'user-2' })
    })

    expect(result.current.items).toEqual([])

    await act(async () => {
      resolveSecond({ items: [second], nextCursor: null })
    })

    await waitFor(() => {
      expect(result.current.items).toEqual([second])
    })
  })

  it('ignores late responses from the previous session', async () => {
    useAuthStore.getState().setUser({ id: 'user-1' })

    const first = createItem('user-1-item')
    const second = createItem('user-2-item')

    let resolveFirst!: (response: PlaybackHistoryResponse) => void

    const firstResponse = new Promise<PlaybackHistoryResponse>((resolve) => {
      resolveFirst = resolve
    })

    const getHistory = vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockReturnValueOnce(firstResponse)
      .mockResolvedValueOnce({ items: [second], nextCursor: null })

    const { result } = renderHook(() => usePlaybackHistory(), {
      wrapper: Wrapper,
    })

    await waitFor(() => {
      expect(getHistory).toHaveBeenCalledTimes(1)
    })

    act(() => {
      useAuthStore.getState().setUser({ id: 'user-2' })
    })

    await waitFor(() => {
      expect(result.current.items).toEqual([second])
    })

    await act(async () => {
      resolveFirst({ items: [first], nextCursor: null })
    })

    expect(result.current.items).toEqual([second])
  })
})