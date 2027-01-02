import type { PlaybackHistoryItem } from '../types/playback-api'

export function selectLatestHistoryItems(
  items: readonly PlaybackHistoryItem[],
): PlaybackHistoryItem[] {
  const seen = new Set<string>()

  return items.filter((item) => {
    const trackId = item.track.id

    if (seen.has(trackId)) return false

    seen.add(trackId)

    return true
  })
}