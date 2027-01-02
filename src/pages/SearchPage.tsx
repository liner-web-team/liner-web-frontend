//Страница поиска: песни, исполнители, альбомы, плейлисты и история запросов.

import { useEffect, useState } from 'react'

import { useSearchHistory } from '../hooks/useSearchHistory'
import { useSearchStore } from '../store/search.store'
import type { CardKind } from '../types/catalog-api'

import SongRow from '../components/dashboard/SongRow'
import SearchCards from '../components/search/SearchCards'
import EmptyState from '../components/ui/EmptyState'
import Icon from '../components/ui/Icon'
import '../styles/search.css'

const SEARCH_DELAY = 400

//Запрос попадает в историю, если его не меняли полторы секунды
const HISTORY_DELAY = 1500

type Tab = 'track' | CardKind

//Вкладки: id понимает сервер, label видит пользователь
const TABS: { id: Tab; label: string }[] = [
  { id: 'track', label: 'Songs' },
  { id: 'artist', label: 'Artists' },
  { id: 'album', label: 'Albums' },
  { id: 'playlist', label: 'Playlists' },
]

export default function SearchPage() {
  const query = useSearchStore((state) => state.query)
  const results = useSearchStore((state) => state.results)
  const status = useSearchStore((state) => state.status)
  const error = useSearchStore((state) => state.error)

  const setQuery = useSearchStore((state) => state.setQuery)
  const search = useSearchStore((state) => state.search)
  const cancel = useSearchStore((state) => state.cancel)
  const reset = useSearchStore((state) => state.reset)

  //Какая вкладка открыта
  const [tab, setTab] = useState<Tab>('track')
  const { history, add, clear } = useSearchHistory()
  const hasQuery = query.trim() !== ''

  //Нажали на карточку: открываем песни по её названию
  function showSongs(text: string) {
    setQuery(text)
    setTab('track')
  }

  //Поиск с задержкой после завершения ввода.
  useEffect(() => {
    //Песни ищем только на вкладке Songs
    if (tab !== 'track' || !query.trim()) {
      return
    }

    //Песни по этому запросу уже загружены: второй раз не спрашиваем
    if (useSearchStore.getState().status !== 'loading') {
      return
    }

    const timeout = window.setTimeout(() => {
      void search()
    }, SEARCH_DELAY)

    return () => {
      window.clearTimeout(timeout)
    }
  }, [query, search, tab])
  
  //Ушли со вкладки Songs или со страницы поиска: запрос песен больше не нужен
  useEffect(() => {
    if (tab !== 'track') return

    return () => cancel()
  }, [tab, cancel])

  //Сохраняет запрос в историю, когда пользователь закончил печатать
  useEffect(() => {
    if (!query.trim()) return

    const timeout = window.setTimeout(() => add(query), HISTORY_DELAY)
    return () => window.clearTimeout(timeout)
  }, [query, add])

  return (
    <section
      className="ln-section"
      aria-busy={tab === 'track' && status === 'loading'}
    >
      <h2 className="ln-heading">
        <Icon name="search" /> Search
      </h2>

      <input
        className="ln-search"
        type="search"
        placeholder="Search by title or artist"
        maxLength={300}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search songs"
      />

      {/* Вкладки видны, когда что-то введено */}
      {hasQuery && (
        <div className="sr-row" role="group" aria-label="What to search">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sr-chip${tab === item.id ? ' is-on' : ''}`}
              aria-pressed={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* История видна, пока поле пустое */}
      {!hasQuery && history.length > 0 && (
        <div className="sr-row" role="group" aria-label="Recent searches">
          <span className="sr-label">Recent searches</span>
          {history.map((item) => (
            <button
              key={item}
              type="button"
              className="sr-chip"
              onClick={() => setQuery(item)}
            >
              {item}
            </button>
          ))}
          <button type="button" className="sr-clear" onClick={clear}>
            Clear history
          </button>
        </div>
      )}

      {/* Исполнители, альбомы и плейлисты */}
      {hasQuery && tab !== 'track' && (
        <SearchCards query={query} kind={tab} onPick={showSongs} />
      )}

      {/* Дальше всё про песни */}
      {status === 'idle' && (
        <EmptyState
          icon="search"
          title="Search for music"
          text="Enter a song title or artist name."
        />
      )}

      {tab === 'track' && status === 'loading' && (
        <div role="status">
          <EmptyState
            icon="search"
            title="Searching..."
            text="Looking for tracks in the music catalog."
          />
        </div>
      )}

      {tab === 'track' && status === 'error' && (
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

      {tab === 'track' && status === 'success' && results.length === 0 && (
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

      {tab === 'track' && status === 'success' && results.length > 0 && (
        <div className="ln-panel ln-two-col">
          {results.map((song) => (
            <SongRow
              key={song.id}
              song={song}
              queue={results}
              context={{ type: 'search' }}
            />
          ))}
        </div>
      )}
    </section>
  )
}