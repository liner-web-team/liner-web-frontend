import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import HistoryPage from '../../../src/pages/HistoryPage'
import type { PlaybackHistoryItem } from '../../../src/types/playback-api'

const mocks = vi.hoisted(() => ({
  play: vi.fn(),
  history: vi.fn(),
}))

vi.mock('../../../src/providers/player.context', () => ({
  usePlayer: () => ({ play: mocks.play }),
}))

vi.mock('../../../src/hooks/usePlaybackHistory', () => ({
  usePlaybackHistory: mocks.history,
}))

function item(
  id: string,
  trackId: string,
  title: string,
  listenedAt: string,
): PlaybackHistoryItem {
  return {
    id,
    playbackSessionId: id,
    listeningSessionId: 'session',
    track: {
      id: trackId,
      title,
      artists: [{ name: 'Test artist' }],
      durationMs: 100000,
    },
    listenedAt,
    playedDurationMs: 5000,
    completionRate: 0.05,
    completed: false,
    skipped: false,
    loopCount: 0,
    hasSeekBackward: false,
  }
}

function setHistory(items: PlaybackHistoryItem[]) {
  mocks.history.mockReturnValue({
    items,
    isPending: false,
    isError: false,
    isFetching: false,
    isFetchingNextPage: false,
    hasNextPage: false,
    refetch: vi.fn(),
  })
}

describe('History playback', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(cleanup)

  it('starts playback only through the Play button', async () => {
    setHistory([
      item('1', 'sc:123', 'First track', '2027-01-02T10:00:00Z'),
    ])

    const user = userEvent.setup()
    render(<HistoryPage />)

    await user.click(screen.getByText('First track'))
    expect(mocks.play).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Play First track' }))

    const song = expect.objectContaining({
      id: 'sc:123',
      playbackTrackId: 'sc:123',
      title: 'First track',
      durationSec: 100,
    })

    expect(mocks.play).toHaveBeenCalledExactlyOnceWith(song, [song], { type: 'library' })
  })

  it('keeps only the latest event for each track', () => {
    setHistory([
      item('1', 'sc:123', 'First track', '2027-01-02T10:00:00Z'),
      item('2', 'sc:456', 'Second track', '2027-01-02T09:00:00Z'),
      item('3', 'sc:123', 'First track', '2027-01-02T08:00:00Z'),
    ])

    render(<HistoryPage />)

    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByTitle('2027-01-02T10:00:00Z')).toBeInTheDocument()
    expect(screen.queryByTitle('2027-01-02T08:00:00Z')).not.toBeInTheDocument()
  })

  it('moves a repeated track to the top after receiving fresh history', () => {
    const first = item('1', 'sc:123', 'First track', '2027-01-02T10:00:00Z')
    const second = item('2', 'sc:456', 'Second track', '2027-01-02T09:00:00Z')

    setHistory([first, second])
    const { rerender } = render(<HistoryPage />)

    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('First track')

    setHistory([
      item('3', 'sc:456', 'Second track', '2027-01-02T11:00:00Z'),
      first,
      second,
    ])

    rerender(<HistoryPage />)

    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Second track')
  })
})