//Интеграционные тесты отображения ошибок и восстановления воспроизведения.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HttpError } from '../../../src/api/clients/http-error'
import { dependencies } from '../../../src/config/dependencies'
import MusicPlayer from '../../../src/components/player/MusicPlayer'
import { PlayerProvider, usePlayer } from '../../../src/providers/player.context'
import { usePlayerStore } from '../../../src/store/player.store'
import type { Song } from '../../../src/types/music'
import type { IPlaybackAdapter, PlaybackAdapterListener } from '../../../src/interfaces/playback-adapter.interface'

const song: Song = {
  id: 'test-song',
  title: 'Test song',
  artist: 'Test artist',
  album: 'Test album',
  artworkUrl: '',
  durationSec: 120,
  playbackTrackId: 'sc:2080701555',
  playCount: 0,
}

function TestPlayer() {
  const player = usePlayer()
  return (
    <>
      <button onClick={() => player.play(song)}>Select track</button>
      <MusicPlayer />
    </>
  )
}

function renderPlayer() {
  render(<PlayerProvider><TestPlayer /></PlayerProvider>)
}

describe('Playback errors in MusicPlayer', () => {
  let disconnect: () => void

  beforeEach(() => {
    disconnect = usePlayerStore.getState().connect()
  })

  afterEach(() => {
    cleanup()
    disconnect()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it.each([
    [401, 'Authorization required. Please sign in again.'],
    [403, 'Access to this track is restricted.'],
    [404, 'This track is unavailable.'],
    [429, 'Too many requests. Please try again later.'],
  ] as const)('displays HTTP %i and allows retry', async (status, message) => {
    const resolve = vi.spyOn(dependencies.playbackService, 'resolve')
      .mockRejectedValueOnce(new HttpError(status, 'HTTP_ERROR', 'Server error'))
    const user = userEvent.setup()
    renderPlayer()

    await user.click(screen.getByRole('button', { name: 'Select track' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: 'Play', exact: true })).toBeEnabled()
    expect(screen.getByRole('slider', { name: 'Seek' })).toBeDisabled()
    expect(screen.getByRole('complementary', { name: 'Music player' }))
      .toHaveAttribute('aria-busy', 'false')
    expect(resolve).toHaveBeenCalledWith(song.playbackTrackId)
  })

  it('clears the error and resumes playback after retry', async () => {
    const resolve = vi.spyOn(dependencies.playbackService, 'resolve')
      .mockRejectedValueOnce(new HttpError(429, 'HTTP_ERROR', 'Server error'))
      .mockResolvedValueOnce({
        trackId: song.playbackTrackId!,
        playback: { type: 'embed', source: 'soundcloud', url: 'https://w.soundcloud.com/player/?url=test' },
      })
    let listener: PlaybackAdapterListener | undefined
    const adapter: IPlaybackAdapter = {
      load: vi.fn().mockResolvedValue(undefined),
      play: vi.fn(async () => { listener?.({ type: 'playing' }) }),
      pause: vi.fn(),
      seek: vi.fn(),
      setVolume: vi.fn(),
      subscribe: vi.fn((callback: PlaybackAdapterListener) => {
        listener = callback
        return () => { listener = undefined }
      }),
      dispose: vi.fn(),
    }
    vi.spyOn(dependencies.playbackAdapterFactory, 'create').mockReturnValue(adapter)
    const user = userEvent.setup()
    renderPlayer()

    await user.click(screen.getByRole('button', { name: 'Select track' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests.')
    await user.click(screen.getByRole('button', { name: 'Play', exact: true }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Pause' })).toBeEnabled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(resolve).toHaveBeenCalledTimes(2)
    expect(adapter.play).toHaveBeenCalledOnce()
  })
})
