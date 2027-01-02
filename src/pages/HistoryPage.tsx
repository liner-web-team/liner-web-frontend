import { selectLatestHistoryItems } from '../utils/selectLatestHistoryItems'
import { usePlayer } from '../providers/player.context'
import { mapCatalogTrackToSong } from '../mappers/catalog-track.mapper'

import { formatDateTime } from '../utils/formatDateTime'
import { usePlaybackHistory } from '../hooks/usePlaybackHistory'
import Icon from '../components/ui/Icon'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { RowSkeletons } from '../components/ui/Skeleton'

const contextLabels = new Map<string, string>([
  ['direct', 'Direct'],
  ['search', 'Search'],
  ['library', 'Library'],
  ['album', 'Album'],
  ['playlist', 'Playlist'],
  ['radio', 'Radio'],
  ['explore', 'Explore'],
])
export default function HistoryPage() {
  const { play } = usePlayer()
  const history = usePlaybackHistory()
  const latestItems = selectLatestHistoryItems(history.items)

  return (
    <section className="ln-section" aria-labelledby="history-heading">
      <h3 id="history-heading" className="ln-heading">
        <Icon name="clock" /> Listening history
      </h3>

      {history.isPending ? (
        <RowSkeletons />
      ) : history.isError && history.items.length === 0 ? (
        <ErrorState
          title="Couldn't load listening history"
          onRetry={() => void history.refetch()}
        />
      ) : history.items.length === 0 ? (
        <EmptyState
          icon="clock"
          title="No listening history yet"
          text="Songs you play will appear here."
        />
      ) : (
        <>
          <ul className="ln-panel space-y-1">
            {latestItems.map((item) => (
              <li
  key={item.id}
  className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 px-2 py-2 sm:grid-cols-[52px_minmax(0,1fr)_auto_auto]"
>
  {item.track.cover?.url ? (
    <img
      className="ln-row__art"
      src={item.track.cover.url}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
    />
  ) : (
    <span className="ln-row__art grid place-items-center">
      <Icon name="wave" />
    </span>
  )}

  <span className="ln-row__text">
    <span className="ln-row__title">
      {item.track.title}
    </span>
    <span className="ln-row__artist">
      {item.track.artists.map((artist) => artist.name).join(', ')}
      {item.context && contextLabels.has(item.context.type) && (
        <span className="ml-2 text-[var(--ln-accent-ink)]">
          · {contextLabels.get(item.context.type)}
        </span>
      )}
    </span>
  </span>

  <time
    className="col-start-2 row-start-2 text-sm tabular-nums text-[var(--ln-muted)] sm:col-start-3 sm:row-start-1"
    dateTime={item.listenedAt}
    title={item.listenedAt}
  >
    {formatDateTime(item.listenedAt) ?? 'Unknown time'}
  </time>

  <button
    type="button"
    className="ln-icon-btn ln-history-play col-start-3 row-start-1 sm:col-start-4"
    aria-label={`Play ${item.track.title}`}
    onClick={() => {
      const song = mapCatalogTrackToSong({
        ...item.track,
        type: 'track',
      })

      play(song, [song], { type: 'library' })
    }}
  >
    <Icon name="play" size={18} />
  </button>
</li>
            ))}
          </ul>

          {history.isFetchNextPageError && (
            <ErrorState
              title="Couldn't load more history"
              onRetry={() => void history.fetchNextPage()}
            />
          )}

          {history.hasNextPage && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                className="ln-btn"
                disabled={history.isFetching}
                onClick={() => void history.fetchNextPage()}
              >
                {history.isFetchingNextPage ? 'Loading...' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}