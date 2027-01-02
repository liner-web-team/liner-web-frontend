// Интеграционные проверки завершения очереди в Player Provider.
import { useEffect } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlayerProvider, usePlayer } from '../../../src/providers/player.context'
import { usePlayerStore } from '../../../src/store/player.store'
import type { Song } from '../../../src/types/music'
import type { PlaybackContext } from '../../../src/types/playback-api'

const song: Song = {
  id: 'last-song', title: 'Last song', artist: 'Artist', album: '',
  artworkUrl: '', durationSec: 120, playbackTrackId: 'sc:123', playCount: 0,
}
const original = usePlayerStore.getState()
let player: ReturnType<typeof usePlayer>

// Предоставляет тесту актуальный контекст плеера.
function Probe() {
  const context = usePlayer()
  useEffect(() => { player = context }, [context])
  return null
}

// Подключает реальный Provider к управляемому состоянию Store.
async function setup(context?: PlaybackContext, queue: Song[] = [song]) {
  const finish = vi.fn()
  const play = vi.fn(async () => {})
  const seek = vi.fn()
  const load = vi.fn(async () => {})
  usePlayerStore.setState({ finishPlaybackSession: finish, play, seek, load })
  render(<PlayerProvider><Probe /></PlayerProvider>)
  await act(async () => { player.play(song, queue, context) })
  act(() => {
    usePlayerStore.setState({ playback: {
      ...original.playback, trackId: song.playbackTrackId!, status: 'playing',
    } })
  })
  return { finish, play, seek, load }
}

// Имитирует переход Engine в состояние естественного завершения.
function endTrack() {
  act(() => {
    usePlayerStore.setState(({ playback }) => ({ playback: { ...playback, status: 'ended' } }))
  })
}

describe('PlayerProvider queue completion', () => {
  afterEach(() => {
    cleanup()
    usePlayerStore.setState(original, true)
    localStorage.clear()
  })

  it('finishes the last track without loading another track', async () => {
    const { finish, load } = await setup()
    endTrack()
    expect(finish).toHaveBeenCalledOnce()
    expect(load).toHaveBeenCalledTimes(1)
    expect(player.currentSong).toEqual(song)
    endTrack()
    expect(finish).toHaveBeenCalledOnce()
  })

  it('keeps the session open in repeat-one mode', async () => {
    const { finish, play, seek } = await setup()
    act(() => { player.cycleRepeat() })
    act(() => { player.cycleRepeat() })
    expect(player.repeat).toBe('one')
    play.mockClear()
    endTrack()
    expect(finish).not.toHaveBeenCalled()
    expect(seek).toHaveBeenCalledWith(0)
    expect(play).toHaveBeenCalledOnce()
  })

  it('passes playback context to the player engine', async () => {
    const { load } = await setup({ type: 'search' })

    expect(load).toHaveBeenLastCalledWith('sc:123', {
      trackDurationMs: 120000,
      context: { type: 'search' },
    })
  })

  it('preserves context while switching tracks in the queue', async () => {
    const nextSong: Song = {
      ...song,
      id: 'next-song',
      playbackTrackId: 'sc:456',
    }

    const { load } = await setup({ type: 'search' }, [song, nextSong])

    await act(async () => { player.next() })

    expect(load).toHaveBeenLastCalledWith('sc:456', {
      trackDurationMs: 120000,
      context: { type: 'search' },
    })
  })

  it('clears the previous context for a new playback without context', async () => {
    const { load } = await setup({ type: 'library' })

    await act(async () => { player.play(song, [song]) })

    expect(load).toHaveBeenLastCalledWith('sc:123', {
      trackDurationMs: 120000,
    })
  })
})
