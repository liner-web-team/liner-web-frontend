// ТЕСТОВЫЕ ДАННЫЕ главного экрана Liner Web Frontend (SCRUM-162, SCRUM-170).
// Все объекты помечены `isDemo: true`. Подсказка: чтобы подключить реальный API (SCRUM-273),
// достаточно поменять загрузчики в `homeLoaders()` — секции и типы останутся теми же.

import { makeArtwork } from '../utils/artwork'
import { getMostListened, getRecentlyPlayed, songs } from './mockSongs'
import type { Song } from '../types/music'
import type {
  DailyMix, FriendActivity, HomeScenario, PopularTrack, SavedTrack, Trend, WaveStation,
} from '../types/home'

const DEMO = { isDemo: true } as const

const byId = new Map(songs.map((s) => [s.id, s]))

/** Находит песни каталога по id. Неизвестный id — ошибка в тестовых данных. */
function pick(ids: string[]): Song[] {
  return ids.map((id) => {
    const song = byId.get(id)
    if (!song) throw new Error(`mockHome: unknown song id "${id}"`)
    return song
  })
}

const dailyMixes: DailyMix[] = [
  { id: 'mix-1', title: 'Daily Mix 1', description: 'Mira Vale, Sana Ito and more', hue: 262, songIds: ['s1', 's5', 's4', 's10', 's3'] },
  { id: 'mix-2', title: 'Daily Mix 2', description: 'Oskar Lind, Kellan Ray and more', hue: 210, songIds: ['s3', 's7', 's6', 's11'] },
  { id: 'mix-3', title: 'Daily Mix 3', description: 'The Harbor Kids, Dana Okafor and more', hue: 168, songIds: ['s2', 's9', 's8', 's12'] },
  { id: 'mix-4', title: 'Daily Mix 4', description: 'Late-night picks for you', hue: 320, songIds: ['s10', 's12', 's7', 's1'] },
  { id: 'mix-5', title: 'Daily Mix 5', description: 'Upbeat songs you replay', hue: 28, songIds: ['s6', 's11', 's2', 's8'] },
].map(({ songIds, hue, ...m }, i) => ({
  ...DEMO, ...m, hue, artworkUrl: makeArtwork(hue, i), songs: pick(songIds),
}))

const waveStations: WaveStation[] = [
  { id: 'wave-mine', title: 'My Wave', mood: 'For you', description: 'An endless stream based on what you play most.', songIds: ['s7', 's8', 's1', 's9', 's10', 's2', 's3'] },
  { id: 'wave-calm', title: 'Calm', mood: 'Calm', description: 'Slow, soft songs to unwind.', songIds: ['s4', 's12', 's1', 's7'] },
  { id: 'wave-energy', title: 'Energy', mood: 'Energy', description: 'Bright, fast tracks to get moving.', songIds: ['s6', 's11', 's2', 's9'] },
  { id: 'wave-focus', title: 'Focus', mood: 'Focus', description: 'Steady background music for work.', songIds: ['s3', 's5', 's10', 's8'] },
].map(({ songIds, ...w }) => ({ ...DEMO, ...w, songs: pick(songIds) }))

const popular: PopularTrack[] = (
  [
    ['s7', 'same', 48_200], ['s8', 'up', 45_900], ['s9', 'up', 41_300], ['s10', 'down', 39_800],
    ['s1', 'new', 37_100], ['s11', 'down', 35_400], ['s2', 'up', 33_000], ['s12', 'same', 30_700],
  ] as [string, Trend, number][]
).map(([id, trend, listeners], i) => ({ ...DEMO, rank: i + 1, trend, listeners, song: pick([id])[0] }))

const mostSaved: SavedTrack[] = (
  [['s4', 12_400], ['s1', 11_900], ['s8', 9_800], ['s3', 8_600], ['s10', 7_300], ['s6', 6_100], ['s12', 5_200]] as [string, number][]
).map(([id, saveCount]) => ({ ...DEMO, saveCount, song: pick([id])[0] }))

const friends: FriendActivity[] = [
  { id: 'f1', name: 'Anna K.', hue: 262, state: 'now', songId: 's3' },
  { id: 'f2', name: 'Max P.', hue: 200, state: 'now', songId: 's8' },
  { id: 'f3', name: 'Sofia L.', hue: 330, state: 'recent', minutesAgo: 12, songId: 's4' },
  { id: 'f4', name: 'Dmytro V.', hue: 140, state: 'recent', minutesAgo: 47, songId: 's11' },
  { id: 'f5', name: 'Iryna M.', hue: 30, state: 'recent', minutesAgo: 95, songId: 's9' },
].map(({ songId, ...f }) => ({ ...DEMO, ...f, song: pick([songId])[0] }) as FriendActivity)

/** Читает сценарий демонстрации из параметра адреса `?demo=`. */
export function parseHomeScenario(value: string | null): HomeScenario {
  return value === 'empty' || value === 'error' ? value : 'normal'
}

/** Оборачивает загрузчик секции: в демо-сценариях возвращает пустой список или ошибку. */
function forScenario<T>(scenario: HomeScenario, load: () => T[]): () => T[] {
  return () => {
    if (scenario === 'error') throw new Error('Demo error')
    if (scenario === 'empty') return []
    return load()
  }
}

export const homeLoaders = (scenario: HomeScenario) => ({
  recentlyPlayed: forScenario(scenario, getRecentlyPlayed),
  dailyMixes: forScenario(scenario, () => dailyMixes),
  wave: forScenario(scenario, () => waveStations),
  popular: forScenario(scenario, () => popular),
  mostListened: forScenario(scenario, getMostListened),
  mostSaved: forScenario(scenario, () => mostSaved),
  friends: forScenario(scenario, () => friends),
})
