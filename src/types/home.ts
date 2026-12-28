// Типы данных главного экрана Liner Web Frontend (SCRUM-162).
// Сейчас наполняются тестовыми данными из src/data/mockHome.ts,
// позже — ответами реальных API (SCRUM-273).

import type { Song } from './music'

/** Каждый тестовый объект явно помечен, чтобы его нельзя было спутать с реальными данными. */
export type DemoMarked = { readonly isDemo: true }

/** Персональный «Щоденний мікс». */
export type DailyMix = DemoMarked & {
  id: string
  title: string
  description: string
  /** Оттенок обложки (0–360). */
  hue: number
  artworkUrl: string
  songs: Song[]
}

/** Станция «Хвиля» — бесконечный поток рекомендаций под настроение. */
export type WaveStation = DemoMarked & {
  id: string
  title: string
  mood: string
  description: string
  songs: Song[]
}

export type Trend = 'up' | 'down' | 'same' | 'new'

/** Трек из чарта «Популярно на Liner». */
export type PopularTrack = DemoMarked & {
  rank: number
  trend: Trend
  listeners: number
  song: Song
}

/** Трек из блока «Найчастіше зберігають». */
export type SavedTrack = DemoMarked & {
  saveCount: number
  song: Song
}

/** Активность друга для блока «Друзі слухають». */
export type FriendActivity = DemoMarked & {
  id: string
  name: string
  /** Оттенок аватара (0–360). */
  hue: number
  /** `now` — слушает прямо сейчас, `recent` — слушал недавно. */
  state: 'now' | 'recent'
  /** Сколько минут назад слушал (для `recent`). */
  minutesAgo?: number
  song: Song
}

/**
 * Сценарий демонстрации главной: обычные данные, пустые секции или ошибка.
 * Включается параметром адреса `?demo=empty` или `?demo=error`.
 */
export type HomeScenario = 'normal' | 'empty' | 'error'
