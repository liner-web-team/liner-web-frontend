import { formatDateTime } from '../utils/formatDateTime'
import { usePlaybackHistory } from '../hooks/usePlaybackHistory'
import Icon from '../components/ui/Icon'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { RowSkeletons } from '../components/ui/Skeleton'

export default function HistoryPage() {
  const history = usePlaybackHistory()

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
            {history.items.map((item) => (
              <li
                key={item.id}
                className="grid grid-cols-[52px_minmax(0,1fr)] sm:grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 px-2 py-2"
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
                  <div className="ln-row__art grid place-items-center">
                    <Icon name="wave" />
                  </div>
                )}

                <div className="ln-row__text">
                  <span className="ln-row__title">
                    {item.track.title}
                  </span>
                  <span className="ln-row__artist">
                    {item.track.artists.map((artist) => artist.name).join(', ')}
                  </span>
                </div>
                              <time
                  className="ln-row__time col-start-2 sm:col-start-auto sm:text-right"
                  dateTime={item.listenedAt}
                  title={item.listenedAt}
                >
                  {formatDateTime(item.listenedAt) ?? 'Unknown time'}
                </time>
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