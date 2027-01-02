//Контракты ответов Playback API Liner Web Backend.

export type PlaybackSource = 'soundcloud' | 'youtube' | 'r2'

export interface AudioPlayback {
  type: 'audio'
  source: PlaybackSource
  url: string
  protocol: 'progressive' | 'hls'
  mimeType?: string
  expiresAt?: string
}

export interface EmbedPlayback {
  type: 'embed'
  source: 'soundcloud' | 'youtube'
  url: string
}

export interface PlaybackResolveResponse {
  trackId: string
  playback: AudioPlayback | EmbedPlayback
}

// Снимок метаданных композиции на момент прослушивания.
export interface PlaybackTrackSnapshot {
  id: string
  title: string
  artists: {
    id?: string
    name: string
  }[]
  album?: {
    id: string
    title: string
  }
  durationMs?: number
  cover?: {
    url: string
    width: number
    height: number
    fallbackUrl?: string
  }
  explicit?: boolean
}

// Контекст, из которого запущена композиция.
export interface PlaybackContext {
  type: string
  id?: string
}

// Контракт отправки события прослушивания в Web Backend.
export interface RecordPlaybackEventRequest {
  playbackSessionId: string
  listeningSessionId: string
  trackId: string
  trackSnapshot?: PlaybackTrackSnapshot
  playedDurationMs: number
  trackDurationMs?: number
  completionRate: number
  completed?: boolean
  skipped?: boolean
  loopCount?: number
  hasSeekBackward?: boolean
  context?: PlaybackContext
}

// Запись персональной истории прослушивания.
export interface PlaybackHistoryItem {
  id: string
  playbackSessionId: string
  listeningSessionId: string
  track: PlaybackTrackSnapshot
  playedDurationMs: number
  completionRate: number
  completed: boolean
  skipped: boolean
  loopCount: number
  hasSeekBackward: boolean
  context?: PlaybackContext
  listenedAt: string
}

// Параметры получения страницы истории.
export interface PlaybackHistoryQuery {
  limit?: number
  cursor?: string
}

// Ответ Web Backend.
export interface PlaybackHistoryResponse {
  items: PlaybackHistoryItem[]
  nextCursor: string | null
}
