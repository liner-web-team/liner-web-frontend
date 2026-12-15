//Контракты официального SoundCloud Widget API.

export interface SoundCloudWidgetProgressEvent {
  relativePosition: number
  loadProgress: number
  currentPosition: number
}

export interface SoundCloudWidgetEvents {
  READY: string
  PLAY: string
  PAUSE: string
  FINISH: string
  PLAY_PROGRESS: string
  SEEK: string
  ERROR: string
}

export interface SoundCloudWidget {
  bind(eventName: string, listener: (event: unknown) => void): void

  unbind(eventName: string): void

  play(): void

  pause(): void

  seekTo(milliseconds: number): void

  setVolume(volume: number): void

  getDuration(callback: (duration: number) => void): void

  getPosition(callback: (position: number) => void): void

  isPaused(callback: (paused: boolean) => void): void
}

export interface SoundCloudWidgetFactory {
  (iframe: HTMLIFrameElement | string): SoundCloudWidget

  Events: SoundCloudWidgetEvents
}

export interface SoundCloudWidgetApi {
  Widget: SoundCloudWidgetFactory
}