//Страница поиска композиций через музыкальный каталог Liner.

import { useEffect } from 'react'

import { useSearchStore } from '../store/search.store'

import SongRow from '../components/dashboard/SongRow'
import EmptyState from '../components/ui/EmptyState'
import Icon from '../components/ui/Icon'

const SEARCH_DELAY = 400

export default function SearchPage() {
  const query = useSearchStore((state) => state.query)
  const results = useSearchStore((state) => state.results)
  const status = useSearchStore((state) => state.status)
  const error = useSearchStore((state) => state.error)

  const setQuery = useSearchStore((state) => state.setQuery)
  const search = useSearchStore((state) => state.search)
  const reset = useSearchStore((state) => state.reset)

  //Поиск с задержкой после завершения ввода.
  useEffect(() => {
    if (!query.trim()) {
      return
    }

    const timeout = window.setTimeout(() => {
      void search()
    }, SEARCH_DELAY)

    return () => {
      window.clearTimeout(timeout)
    }
  }, [query, search])

  return (
    <section
      className="ln-section"
      aria-busy={status === 'loading'}
    >
      <h2 className="ln-heading">
        <Icon name="search" /> Search
      </h2>

      <input
        className="ln-search"
        type="search"
        placeholder="Search by title or artist"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search songs"
      />

      {status === 'idle' && (
        <EmptyState
          icon="search"
          title="Search for music"
          text="Enter a song title or artist name."
        />
      )}

      {status === 'loading' && (
        <div role="status">
          <EmptyState
            icon="search"
            title="Searching..."
            text="Looking for tracks in the music catalog."
          />
        </div>
      )}

      {status === 'error' && (
        <div role="alert">
          <EmptyState
            icon="search"
            title="Search failed"
            text={error ?? 'Unable to search tracks.'}
            action={
              <button
                type="button"
                className="ln-btn"
                onClick={() => void search()}
              >
                Try again
              </button>
            }
          />
        </div>
      )}

      {status === 'success' && results.length === 0 && (
        <EmptyState
          icon="search"
          title={`No songs match “${query}”`}
          text="Try a different title or artist."
          action={
            <button
              type="button"
              className="ln-btn"
              onClick={reset}
            >
              Clear search
            </button>
          }
        />
      )}

      {status === 'success' && results.length > 0 && (
        <div className="ln-panel ln-two-col">
          {results.map((song) => (
            <SongRow
              key={song.id}
              song={song}
              queue={results}
            />
          ))}
        </div>
      )}
    </section>
  )
}