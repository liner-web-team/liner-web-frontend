//Управление очередью воспроизведения и интеграция плеера с Player Store.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { songs as catalog } from '../data/mockSongs'
import { usePlayerStore } from '../store/player.store'

import type { Song, RepeatMode } from '../types/music'
import type { PlaybackContext } from '../types/playback-api'

type PlayerState = {
  currentSong: Song | null
  isPlaying: boolean
  isLoading: boolean
  canPlay: boolean
  unavailable: boolean
  playbackError: string | null
  progress: number
  duration: number
  volume: number
  shuffle: boolean
  repeat: RepeatMode
  library: string[]
  play: (song: Song, queue?: Song[], context?: PlaybackContext) => void
  toggle: () => void
  next: () => void
  prev: () => void
  seek: (seconds: number) => void
  setVolume: (v: number) => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  toggleLibrary: (id: string) => void
  isSaved: (id: string) => boolean
  clearLibrary: () => void
}

const PlayerContext = createContext<PlayerState | null>(null)

//Формирование отдельного ключа музыкальной библиотеки для каждого аккаунта.
const libraryKey = (userId: string | null) =>
  `liner.library:${userId ?? 'guest'}`

//Восстановление локальной музыкальной библиотеки пользователя.
function loadLibrary(key: string): string[] {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(key) ?? '[]',
    )

    return Array.isArray(parsed)
      ? parsed.filter((x) => typeof x === 'string')
      : []
  } catch {
    return []
  }
}

export function PlayerProvider({
  children,
  userId = null,
}: {
  children: ReactNode
  userId?: string | null
}) {
  const libKey = libraryKey(userId)

  const playback = usePlayerStore((state) => state.playback)

  const setVolume = usePlayerStore((state) => state.setVolume)

  const revision = useRef(0)
  const playbackContext = useRef<PlaybackContext | undefined>(undefined)

  const [queue, setQueue] = useState<Song[]>(catalog)

  const [currentSong, setCurrentSong] = useState<Song | null>(null)

  const [shuffle, setShuffle] = useState(false)

  const [repeat, setRepeat] = useState<RepeatMode>('off')

  const [library, setLibrary] = useState<string[]>(
    () => loadLibrary(libKey),
  )

  const isCurrentTrack = Boolean(
    currentSong?.playbackTrackId &&
    currentSong.playbackTrackId === playback.trackId,
  )

  const isPlaying =
    isCurrentTrack && playback.status === 'playing'

  const isLoading =
    isCurrentTrack && playback.status === 'loading'

  const playbackError =
    isCurrentTrack ? playback.error : null

  const unavailable = Boolean(
    currentSong &&
    (
      !currentSong.playbackTrackId ||
      (isCurrentTrack && playback.status === 'error')
    ),
  )

  const canPlay =
    isCurrentTrack &&
    (
      playback.status === 'ready' ||
      playback.status === 'playing' ||
      playback.status === 'paused' ||
      playback.status === 'ended'
    )

  const progress = isCurrentTrack ? playback.position : 0

  const duration =
    isCurrentTrack && playback.duration > 0
      ? playback.duration
      : currentSong?.durationSec ?? 0

  const volume = playback.volume

  //Сохранение локальной музыкальной библиотеки текущего пользователя.
  useEffect(() => {
    try {
      localStorage.setItem(
        libKey,
        JSON.stringify(library),
      )
    } catch {
      //Игнорирование ошибок локального хранилища.
    }
  }, [libKey, library])

  //Отмена устаревших асинхронных операций при уничтожении провайдера.
  useEffect(() => {
    return () => {
      revision.current += 1
    }
  }, [])

  //Загрузка выбранной композиции через Player Engine.
  const load = useCallback((song: Song) => {
    const currentRevision = ++revision.current

    const player = usePlayerStore.getState()

    setCurrentSong(song)

    if (!song.playbackTrackId) {
      player.reset()
      return
    }

    const trackId = song.playbackTrackId

    // Передаёт сохранённые метаданные и известную длительность в Engine.
    const trackDurationMs = Math.round(song.durationSec * 1000)

    void player.load(trackId, {
      ...(playbackContext.current !== undefined && {
        context: playbackContext.current,
      }),
      ...(song.trackSnapshot !== undefined && {
        trackSnapshot: song.trackSnapshot,
      }),
      ...(Number.isFinite(trackDurationMs) && trackDurationMs > 0 && {
        trackDurationMs,
      }),
    })
      .then(async () => {
        const currentPlayback =
          usePlayerStore.getState().playback

        if (
          currentRevision !== revision.current ||
          currentPlayback.trackId !== trackId ||
          currentPlayback.status !== 'ready'
        ) {
          return
        }

        await player.play()
      })
      .catch(() => {
        //Ошибка отображается через состояние Player Engine.
      })
  }, [])

  //Выбор композиции и новой очереди.
  const play = useCallback((
    song: Song,
    newQueue?: Song[],
    context?: PlaybackContext,
  ) => {
    playbackContext.current = context

    if (newQueue) {
      setQueue(newQueue)
    }

    load(song)
  }, [load])

  //Переключение композиций в очереди.
  const step = useCallback((
    dir: 1 | -1,
    auto = false,
  ) => {
    if (!currentSong || queue.length === 0) {
      if (auto) {
        usePlayerStore.getState().finishPlaybackSession()
      }

      return
    }

    const idx = queue.findIndex(
      (song) => song.id === currentSong.id,
    )

    let nextIdx: number

    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length)
      } while (nextIdx === idx)
    } else {
      nextIdx = idx + dir

      if (nextIdx >= queue.length) {
        if (auto && repeat === 'off') {
          // Завершает статистику, когда очередь закончилась.
          usePlayerStore.getState().finishPlaybackSession()
          return
        }

        nextIdx = 0
      }

      if (nextIdx < 0) {
        nextIdx = queue.length - 1
      }
    }

    const nextSong = queue[nextIdx]

    if (nextSong) {
      load(nextSong)
    } else if (auto) {
      usePlayerStore.getState().finishPlaybackSession()
    }
  }, [currentSong, queue, shuffle, repeat, load])

  const next = useCallback(() => {
    step(1)
  }, [step])

  //Возврат к началу или предыдущей композиции.
  const prev = useCallback(() => {
    const player = usePlayerStore.getState()

    if (
      player.playback.trackId === currentSong?.playbackTrackId &&
      player.playback.status !== 'error' &&
      player.playback.position > 3
    ) {
      player.seek(0)
      return
    }

    step(-1)
  }, [currentSong, step])

  //Обработка завершения композиции.
  useEffect(() => {
    return usePlayerStore.subscribe((state, previous) => {
      if (
        state.playback.status !== 'ended' ||
        previous.playback.status === 'ended' ||
        state.playback.trackId !== currentSong?.playbackTrackId
      ) {
        return
      }

      if (repeat === 'one') {
        state.seek(0)

        void state.play().catch(() => {
          //Ошибка отображается через состояние Player Engine.
        })

        return
      }

      step(1, true)
    })
  }, [currentSong, repeat, step])

  //Управление воспроизведением, паузой и повторной загрузкой после ошибки.
  const toggle = useCallback(() => {
    const player = usePlayerStore.getState()

    if (
      !currentSong?.playbackTrackId ||
      player.playback.trackId !== currentSong.playbackTrackId
    ) {
      return
    }

    //Повторная загрузка композиции после ошибки воспроизведения.
    if (player.playback.status === 'error') {
      load(currentSong)
      return
    }

    if (player.playback.status === 'playing') {
      player.pause()
      return
    }

    if (
      player.playback.status === 'ready' ||
      player.playback.status === 'paused' ||
      player.playback.status === 'ended'
    ) {
      if (player.playback.status === 'ended') {
        player.seek(0)
      }

      void player.play().catch(() => {
        //Ошибка отображается через состояние Player Engine.
      })
    }
  }, [currentSong, load])

  //Перемотка текущей композиции.
  const seek = useCallback((seconds: number) => {
    const player = usePlayerStore.getState()

    if (
      currentSong?.playbackTrackId &&
      player.playback.trackId === currentSong.playbackTrackId
    ) {
      player.seek(seconds)
    }
  }, [currentSong])

  const value = useMemo<PlayerState>(() => ({
    currentSong,
    isPlaying,
    isLoading,
    canPlay,
    unavailable,
    playbackError,
    progress,
    duration,
    volume,
    shuffle,
    repeat,
    library,
    play,
    toggle,
    next,
    prev,
    seek,

    setVolume,

    toggleShuffle: () => setShuffle((s) => !s),

    cycleRepeat: () => setRepeat(
      (r) => r === 'off' ? 'all' : r === 'all' ? 'one' : 'off',
    ),

    toggleLibrary: (id) => setLibrary(
      (l) => l.includes(id)
        ? l.filter((x) => x !== id)
        : [...l, id],
    ),

    isSaved: (id) => library.includes(id),

    clearLibrary: () => setLibrary([]),
  }), [
    currentSong,
    isPlaying,
    isLoading,
    canPlay,
    unavailable,
    playbackError,
    progress,
    duration,
    volume,
    shuffle,
    repeat,
    library,
    play,
    toggle,
    next,
    prev,
    seek,
    setVolume,
  ])

  return (
    <PlayerContext.Provider value={value}>
      {children}
    </PlayerContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePlayer(): PlayerState {
  const ctx = useContext(PlayerContext)

  if (!ctx) {
    throw new Error(
      'usePlayer must be used inside <PlayerProvider>',
    )
  }

  return ctx
}