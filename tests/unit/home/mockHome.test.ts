// Модульные тесты тестовых данных главного экрана (SCRUM-170).
import { describe, expect, it } from 'vitest'

import { homeLoaders, parseHomeScenario } from '../../../src/data/mockHome'
import { formatCount } from '../../../src/utils/formatCount'

describe('parseHomeScenario', () => {
  it('reads the supported demo scenarios', () => {
    expect(parseHomeScenario('empty')).toBe('empty')
    expect(parseHomeScenario('error')).toBe('error')
  })

  it('falls back to normal for missing or unknown values', () => {
    expect(parseHomeScenario(null)).toBe('normal')
    expect(parseHomeScenario('something')).toBe('normal')
  })
})

describe('homeLoaders', () => {
  const load = homeLoaders('normal')

  it('returns data for every home section', () => {
    for (const section of Object.values(load)) {
      expect(section().length).toBeGreaterThan(0)
    }
  })

  it('marks every demo object as test data', () => {
    const marked = [load.dailyMixes(), load.wave(), load.popular(), load.mostSaved(), load.friends()].flat()
    expect(marked.every((item) => item.isDemo === true)).toBe(true)
  })

  it('gives every mix and wave station at least one song', () => {
    expect(load.dailyMixes().every((m) => m.songs.length > 0)).toBe(true)
    expect(load.wave().every((w) => w.songs.length > 0)).toBe(true)
  })

  it('ranks popular tracks 1..n with listeners in descending order', () => {
    const chart = load.popular()
    expect(chart.map((t) => t.rank)).toEqual(chart.map((_, i) => i + 1))
    const listeners = chart.map((t) => t.listeners)
    expect(listeners).toEqual([...listeners].sort((a, b) => b - a))
  })

  it('sorts most saved songs by save count', () => {
    const saves = load.mostSaved().map((t) => t.saveCount)
    expect(saves).toEqual([...saves].sort((a, b) => b - a))
  })

  it('gives minutesAgo only to friends who listened recently', () => {
    for (const f of load.friends()) {
      if (f.state === 'recent') expect(f.minutesAgo).toBeGreaterThan(0)
      else expect(f.minutesAgo).toBeUndefined()
    }
  })

  it('returns empty lists in the empty scenario', () => {
    for (const section of Object.values(homeLoaders('empty'))) {
      expect(section()).toEqual([])
    }
  })

  it('throws in the error scenario', () => {
    for (const section of Object.values(homeLoaders('error'))) {
      expect(() => section()).toThrow()
    }
  })
})

describe('formatCount', () => {
  it('shortens thousands and millions', () => {
    expect(formatCount(980)).toBe('980')
    expect(formatCount(12_400)).toBe('12.4K')
    expect(formatCount(48_200)).toBe('48.2K')
    expect(formatCount(150_000)).toBe('150K')
    expect(formatCount(1_250_000)).toBe('1.3M')
  })
})
