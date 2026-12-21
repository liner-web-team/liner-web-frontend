// Модульные тесты сбора статистики прослушивания.
import { describe, expect, it } from 'vitest'
import { PlaybackEventTracker } from '../../../src/services/player/playback-event-tracker'
import type { PlaybackTrackSnapshot } from '../../../src/types/playback-api'

const trackId = 'sc:2080701555'
const snapshot: PlaybackTrackSnapshot = {
  id: trackId, title: 'Track', artists: [{ name: 'Artist' }], durationMs: 180_000,
}

// Создаёт Tracker с управляемым временем и предсказуемыми ID.
function setup() {
  let now = 0
  let id = 0
  const tracker = new PlaybackEventTracker({ now: () => now, createId: () => `id-${++id}` })
  return { tracker, advance: (ms: number) => { now += ms } }
}

describe('PlaybackEventTracker', () => {
  it('starts and finishes a session with the expected payload', () => {
    const { tracker } = setup()
    tracker.start({ trackId, trackSnapshot: snapshot, context: { type: 'search' } })
    expect(tracker.hasActiveSession()).toBe(true)
    tracker.addPlayedDuration(60_000)
    expect(tracker.finish()).toEqual({
      playbackSessionId: 'id-1', listeningSessionId: 'id-2', trackId,
      trackSnapshot: snapshot, trackDurationMs: 180_000, playedDurationMs: 60_000,
      completionRate: 1 / 3, completed: false, skipped: false, loopCount: 0,
      hasSeekBackward: false, context: { type: 'search' },
    })
    expect(tracker.hasActiveSession()).toBe(false)
    expect(tracker.finish()).toBeNull()
  })
  it('rejects a second start without losing the first session', () => {
    const { tracker } = setup()
    tracker.start({ trackId })
    expect(() => tracker.start({ trackId: 'sc:2' })).toThrow()
    tracker.addPlayedDuration(3000)
    expect(tracker.finish()?.trackId).toBe(trackId)
  })
  it.each([0, 2999, 2999.9])('discards incomplete playback of %s ms', (ms) => {
    const { tracker } = setup()
    tracker.start({ trackId })
    tracker.addPlayedDuration(ms)
    expect(tracker.finish()).toBeNull()
  })
  it.each([3000, 29999])('marks %s ms as skipped', (ms) => {
    const { tracker } = setup()
    tracker.start({ trackId })
    tracker.addPlayedDuration(ms)
    expect(tracker.finish()?.skipped).toBe(true)
  })
  it('does not mark 30 seconds as skipped', () => {
    const { tracker } = setup()
    tracker.start({ trackId })
    tracker.addPlayedDuration(30_000)
    expect(tracker.finish()?.skipped).toBe(false)
  })
  it('retains a naturally completed short session', () => {
    const { tracker } = setup()
    tracker.start({ trackId, trackDurationMs: 2000 })
    tracker.addPlayedDuration(2000)
    tracker.markCompleted()
    expect(tracker.finish()).toMatchObject({ completed: true, skipped: false, completionRate: 1 })
  })
  it('counts loops and backward seeks and caps completion rate', () => {
    const { tracker } = setup()
    tracker.start({ trackId, trackDurationMs: 180_000 })
    tracker.addPlayedDuration(180_000)
    tracker.markCompleted()
    tracker.incrementLoopCount()
    tracker.markSeekBackward()
    tracker.addPlayedDuration(180_000)
    expect(tracker.finish()).toMatchObject({ playedDurationMs: 360_000, completionRate: 1, loopCount: 1, hasSeekBackward: true })
  })
  it('ignores invalid elapsed intervals', () => {
    const { tracker } = setup()
    tracker.start({ trackId })
    for (const ms of [NaN, Infinity, -Infinity, -10, 0]) tracker.addPlayedDuration(ms)
    tracker.addPlayedDuration(3000.4)
    expect(tracker.finish()?.playedDurationMs).toBe(3000)
  })
  it('caps accumulated time at the PostgreSQL integer limit', () => {
    const { tracker } = setup()
    tracker.start({ trackId })
    tracker.addPlayedDuration(3_000_000_000)
    expect(tracker.finish()?.playedDurationMs).toBe(2_147_483_647)
  })
  it('updates duration and ignores invalid updates', () => {
    const { tracker } = setup()
    tracker.start({ trackId, trackDurationMs: 1000 })
    tracker.updateTrackDuration(6000.4)
    tracker.updateTrackDuration(NaN)
    tracker.updateTrackDuration(3_000_000_000)
    tracker.addPlayedDuration(3000)
    expect(tracker.finish()).toMatchObject({ trackDurationMs: 6000, completionRate: 0.5 })
  })
  it('omits unknown duration', () => {
    const { tracker } = setup()
    tracker.start({ trackId, trackDurationMs: -1 })
    tracker.addPlayedDuration(3000)
    const event = tracker.finish()
    expect(event).not.toHaveProperty('trackDurationMs')
    expect(event?.completionRate).toBe(0)
  })
  it('falls back to snapshot duration', () => {
    const { tracker } = setup()
    tracker.start({ trackId, trackDurationMs: NaN, trackSnapshot: snapshot })
    tracker.addPlayedDuration(3000)
    expect(tracker.finish()?.trackDurationMs).toBe(180_000)
  })
  it.each([
    { ...snapshot, id: 'sc:2' },
    { ...snapshot, title: ' ' },
    { ...snapshot, artists: [] },
    { ...snapshot, artists: [{ name: ' ' }] },
    { ...snapshot, durationMs: 1.5 },
  ])('omits invalid snapshot %#', (invalid) => {
    const { tracker } = setup()
    tracker.start({ trackId, trackSnapshot: invalid })
    tracker.addPlayedDuration(3000)
    expect(tracker.finish()).not.toHaveProperty('trackSnapshot')
  })
  it('copies snapshot and context at session start', () => {
    const { tracker } = setup()
    const copy = structuredClone(snapshot)
    const context = { type: 'search', id: 'original' }
    tracker.start({ trackId, trackSnapshot: copy, context })
    copy.artists[0].name = 'Changed'
    context.id = 'changed'
    tracker.addPlayedDuration(3000)
    expect(tracker.finish()).toMatchObject({ trackSnapshot: snapshot, context: { type: 'search', id: 'original' } })
  })
  it('omits invalid context', () => {
    const { tracker } = setup()
    tracker.start({ trackId, context: { type: 'search', id: ' ' } })
    tracker.addPlayedDuration(3000)
    expect(tracker.finish()).not.toHaveProperty('context')
  })
  it('reuses listening session but creates a new playback session', () => {
    const { tracker, advance } = setup()
    tracker.start({ trackId })
    tracker.addPlayedDuration(3000)
    const first = tracker.finish()
    advance(29 * 60_000)
    tracker.start({ trackId })
    tracker.addPlayedDuration(3000)
    const second = tracker.finish()
    expect(second?.listeningSessionId).toBe(first?.listeningSessionId)
    expect(second?.playbackSessionId).not.toBe(first?.playbackSessionId)
  })
  it('creates a new listening session after 30 minutes of inactivity', () => {
    const { tracker, advance } = setup()
    tracker.start({ trackId })
    advance(3000)
    tracker.addPlayedDuration(3000)
    const first = tracker.finish()
    advance(30 * 60_000)
    tracker.start({ trackId })
    tracker.addPlayedDuration(3000)
    expect(tracker.finish()?.listeningSessionId).not.toBe(first?.listeningSessionId)
  })
  it('resets both sessions when changing user', () => {
    const { tracker } = setup()
    tracker.start({ trackId })
    tracker.addPlayedDuration(3000)
    const first = tracker.finish()
    tracker.start({ trackId })
    tracker.reset()
    expect(tracker.finish()).toBeNull()
    tracker.start({ trackId })
    tracker.addPlayedDuration(3000)
    expect(tracker.finish()?.listeningSessionId).not.toBe(first?.listeningSessionId)
  })
  it('ignores updates without an active session', () => {
    const { tracker } = setup()
    tracker.addPlayedDuration(3000)
    tracker.updateTrackDuration(10000)
    tracker.markSeekBackward()
    tracker.incrementLoopCount()
    tracker.markCompleted()
    expect(tracker.finish()).toBeNull()
  })
})
