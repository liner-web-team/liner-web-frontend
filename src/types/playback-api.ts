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