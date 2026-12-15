//Общие модели музыкального каталога и плеера.

export type Song = {
  id: string
  title: string
  artist: string
  album: string
  artworkUrl: string
  durationSec: number
  audioUrl?: string
  playbackTrackId?: string
  playCount: number
  lastPlayedAt?: string
  isRecent?: boolean
}

export type RepeatMode = 'off' | 'all' | 'one'