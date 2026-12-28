// Сбор статистики фактического прослушивания композиций.

import type {
  PlaybackContext,
  PlaybackTrackSnapshot,
  RecordPlaybackEventRequest,
} from '../../types/playback-api'

// Минимальная продолжительность сохраняемого прослушивания.
const MIN_PLAYED_DURATION_MS = 3_000

// Порог определения пропущенной композиции.
const SKIP_THRESHOLD_MS = 30_000

// Максимальный период неактивности сессии прослушивания.
const LISTENING_SESSION_IDLE_MS = 30 * 60 * 1000

// Максимальное значение целочисленного поля PostgreSQL.
const MAX_INTEGER = 2_147_483_647

// Исходные данные для начала воспроизведения композиции.
interface PlaybackSessionInput {
  trackId: string
  trackSnapshot?: PlaybackTrackSnapshot
  trackDurationMs?: number
  context?: PlaybackContext
}

// Внутреннее состояние сессии воспроизведения композиции.
interface PlaybackSession extends PlaybackSessionInput {
  playbackSessionId: string
  listeningSessionId: string
  playedDurationMs: number
  completed: boolean
  loopCount: number
  hasSeekBackward: boolean
}

// Состояние общего периода прослушивания.
interface ListeningSession {
  id: string
  lastActivityAt: number
}

// Зависимости Tracker для управления временем и идентификаторами.
interface PlaybackEventTrackerDependencies {
  now: () => number
  createId: () => string
}

// Нормализует продолжительность для передачи в Backend.
function normalizeDurationMs(
  durationMs: number | undefined,
): number | undefined {
  if (
    durationMs === undefined ||
    !Number.isFinite(durationMs) ||
    durationMs < 1 ||
    durationMs > MAX_INTEGER
  ) {
    return undefined
  }

  return Math.round(durationMs)
}

// Проверяет основные метаданные снимка композиции.
function isValidTrackSnapshot(
  snapshot: PlaybackTrackSnapshot,
  trackId: string,
): boolean {
  return (
    snapshot.id === trackId &&
    snapshot.title.trim().length > 0 &&
    snapshot.artists.length > 0 &&
    snapshot.artists.every(
      (artist) => artist.name.trim().length > 0,
    ) &&
    (
      snapshot.durationMs === undefined ||
      (
        Number.isInteger(snapshot.durationMs) &&
        snapshot.durationMs > 0 &&
        snapshot.durationMs <= MAX_INTEGER
      )
    )
  )
}

export class PlaybackEventTracker {
  private playbackSession: PlaybackSession | null = null
  private listeningSession: ListeningSession | null = null
  private readonly dependencies: PlaybackEventTrackerDependencies

  // Инициализирует Tracker с источником времени и генератором ID.
  constructor(dependencies: PlaybackEventTrackerDependencies) {
    this.dependencies = dependencies
  }

  // Возвращает текущую сессию прослушивания или создаёт новую.
  private getListeningSessionId(): string {
    const now = this.dependencies.now()

    if (
      !this.listeningSession ||
      now - this.listeningSession.lastActivityAt >= LISTENING_SESSION_IDLE_MS
    ) {
      this.listeningSession = {
        id: this.dependencies.createId(),
        lastActivityAt: now,
      }
    } else {
      this.listeningSession.lastActivityAt = now
    }

    return this.listeningSession.id
  }

  // Обновляет время последней активности пользователя.
  private touchListeningSession(): void {
    if (this.listeningSession) {
      this.listeningSession.lastActivityAt = this.dependencies.now()
    }
  }

  // Создаёт новую сессию воспроизведения композиции.
  start(input: PlaybackSessionInput): void {
    if (this.playbackSession) {
      throw new Error('Previous playback session is still active')
    }

    const trackSnapshot =
      input.trackSnapshot &&
      isValidTrackSnapshot(input.trackSnapshot, input.trackId)
        ? structuredClone(input.trackSnapshot)
        : undefined

    const trackDurationMs =
      normalizeDurationMs(input.trackDurationMs) ??
      normalizeDurationMs(trackSnapshot?.durationMs)

    const context =
      input.context &&
      input.context.type.trim().length > 0 &&
      (
        input.context.id === undefined ||
        input.context.id.trim().length > 0
      )
        ? { ...input.context }
        : undefined

    this.playbackSession = {
      trackId: input.trackId,
      playbackSessionId: this.dependencies.createId(),
      listeningSessionId: this.getListeningSessionId(),
      playedDurationMs: 0,
      completed: false,
      loopCount: 0,
      hasSeekBackward: false,
      ...(trackSnapshot !== undefined && { trackSnapshot }),
      ...(trackDurationMs !== undefined && { trackDurationMs }),
      ...(context !== undefined && { context }),
    }
  }

  // Увеличивает фактическое время прослушивания композиции.
  addPlayedDuration(durationMs: number): void {
    if (
      !this.playbackSession ||
      !Number.isFinite(durationMs) ||
      durationMs <= 0
    ) {
      return
    }

    this.playbackSession.playedDurationMs = Math.min(
      this.playbackSession.playedDurationMs + durationMs,
      MAX_INTEGER,
    )

    this.touchListeningSession()
  }

  // Обновляет известную продолжительность композиции.
  updateTrackDuration(durationMs: number): void {
    const normalized = normalizeDurationMs(durationMs)

    if (!this.playbackSession || normalized === undefined) {
      return
    }

    this.playbackSession.trackDurationMs = normalized
  }

  // Фиксирует факт перемотки композиции назад.
  markSeekBackward(): void {
    if (!this.playbackSession) {
      return
    }

    this.playbackSession.hasSeekBackward = true
  }

  // Увеличивает количество повторов композиции.
  incrementLoopCount(): void {
    if (!this.playbackSession) {
      return
    }

    this.playbackSession.loopCount = Math.min(
      this.playbackSession.loopCount + 1,
      MAX_INTEGER,
    )

    this.touchListeningSession()
  }

  // Фиксирует естественное завершение композиции.
  markCompleted(): void {
    if (!this.playbackSession) {
      return
    }

    this.playbackSession.completed = true
    this.touchListeningSession()
  }

  // Завершает сессию и формирует событие для отправки в Backend.
  finish(): RecordPlaybackEventRequest | null {
    const session = this.playbackSession

    if (!session) {
      return null
    }

    this.playbackSession = null

    const playedDurationMs = Math.round(session.playedDurationMs)

    if (
      session.playedDurationMs < MIN_PLAYED_DURATION_MS &&
      !session.completed
    ) {
      return null
    }

    const trackDurationMs = session.trackDurationMs

    const completionRate =
      trackDurationMs !== undefined && trackDurationMs > 0
        ? Math.min(playedDurationMs / trackDurationMs, 1)
        : 0

    return {
      playbackSessionId: session.playbackSessionId,
      listeningSessionId: session.listeningSessionId,
      trackId: session.trackId,
      ...(session.trackSnapshot !== undefined && {
        trackSnapshot: session.trackSnapshot,
      }),
      playedDurationMs,
      ...(trackDurationMs !== undefined && {
        trackDurationMs,
      }),
      completionRate,
      completed: session.completed,
      skipped:
        !session.completed &&
        session.playedDurationMs < SKIP_THRESHOLD_MS,
      loopCount: session.loopCount,
      hasSeekBackward: session.hasSeekBackward,
      ...(session.context !== undefined && {
        context: session.context,
      }),
    }
  }

  // Проверяет наличие активной сессии воспроизведения.
  hasActiveSession(): boolean {
    return this.playbackSession !== null
  }

  // Сбрасывает состояние Tracker при смене пользователя.
  reset(): void {
    this.playbackSession = null
    this.listeningSession = null
  }
}