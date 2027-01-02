import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import LibraryLayout from '../../../src/layouts/LibraryLayout'
import LibraryPage from '../../../src/pages/LibraryPage'
import HistoryPage from '../../../src/pages/HistoryPage'
import ProtectedRoute from '../../../src/routes/ProtectedRoute'
import { PlayerProvider } from '../../../src/providers/player.context'
import { useAuthStore } from '../../../src/store/auth.store'
import { dependencies } from '../../../src/config/dependencies'
import { songs } from '../../../src/data/mockSongs'
import type {
  PlaybackHistoryItem,
  PlaybackHistoryResponse,
} from '../../../src/types/playback-api'

let client: QueryClient

function createItem(id: string): PlaybackHistoryItem {
  return {
    id,
    playbackSessionId: `playback-${id}`,
    listeningSessionId: `listening-${id}`,
    track: {
      id: `track-${id}`,
      title: `Track ${id}`,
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

function renderLibrary(path = '/library/history') {
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<div>Sign in page</div>} />

          <Route element={<ProtectedRoute />}>
            <Route
              path="/library"
              element={
                <PlayerProvider userId="user-1">
                  <LibraryLayout />
                </PlayerProvider>
              }
            >
              <Route index element={<LibraryPage />} />
              <Route path="history" element={<HistoryPage />} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Listening history page', () => {
  beforeEach(() => {
    useAuthStore.getState().clearLocalSession()
    useAuthStore.getState().setUser({ id: 'user-1' })

    localStorage.removeItem('liner.library:user-1')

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
    localStorage.removeItem('liner.library:user-1')
  })

  it('displays history and loads the next page', async () => {
    vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockResolvedValueOnce({
        items: [createItem('first')],
        nextCursor: 'a0000000-0000-4000-8000-000000000001',
      })
      .mockResolvedValueOnce({
        items: [createItem('second')],
        nextCursor: null,
      })

    renderLibrary()

    expect(await screen.findByText('Track first')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))

    expect(await screen.findByText('Track second')).toBeInTheDocument()
    expect(screen.getByText('Track first')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load more' }))
      .not.toBeInTheDocument()
  })

  it('shows loading while history is being requested', async () => {
    let complete!: (response: PlaybackHistoryResponse) => void

    vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockReturnValueOnce(new Promise((resolve) => {
        complete = resolve
      }))

    renderLibrary()

    expect(screen.getByLabelText('Loading songs')).toBeInTheDocument()

    await act(async () => {
      complete({ items: [], nextCursor: null })
    })

    expect(await screen.findByText('No listening history yet'))
      .toBeInTheDocument()
  })

  it('displays an empty history', async () => {
    vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockResolvedValueOnce({ items: [], nextCursor: null })

    renderLibrary()

    expect(await screen.findByText('No listening history yet'))
      .toBeInTheDocument()
  })

  it('displays errors and allows retrying', async () => {
    vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockRejectedValueOnce(new Error('Server error'))
      .mockResolvedValueOnce({
        items: [createItem('recovered')],
        nextCursor: null,
      })

    renderLibrary()

    expect(await screen.findByRole('alert')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Track recovered')).toBeInTheDocument()
  })

  it('preserves the existing saved music page', async () => {
    const savedSong = songs[0]!

    localStorage.setItem(
      'liner.library:user-1',
      JSON.stringify([savedSong.id]),
    )

    vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockResolvedValueOnce({ items: [], nextCursor: null })

    renderLibrary('/library')

    expect(screen.getByText(savedSong.title)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'History' }))

    expect(await screen.findByText('No listening history yet'))
      .toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'Saved music' }))

    expect(screen.getByText(savedSong.title)).toBeInTheDocument()
  })

  it('redirects unauthenticated users to login', () => {
    useAuthStore.getState().clearLocalSession()

    const getHistory = vi.spyOn(dependencies.playbackHistoryService, 'getHistory')
      .mockResolvedValue({ items: [], nextCursor: null })

    renderLibrary()

    expect(screen.getByText('Sign in page')).toBeInTheDocument()
    expect(getHistory).not.toHaveBeenCalled()
  })
})