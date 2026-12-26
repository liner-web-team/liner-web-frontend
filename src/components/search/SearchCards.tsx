//Сетка карточек: исполнители, альбомы или плейлисты.

import EmptyState from '../ui/EmptyState'
import { useCatalogCards } from '../../hooks/useCatalogCards'
import type { CardKind, CatalogCard } from '../../types/catalog-api'

type Props = {
  query: string
  kind: CardKind
  //Что сделать при нажатии на карточку: искать песни по этому тексту
  onPick: (text: string) => void
}

//Главная подпись карточки
function getTitle(card: CatalogCard): string {
  return card.name ?? card.title ?? 'Untitled'
}

//Имена исполнителей через запятую
function getArtists(card: CatalogCard): string {
  return (card.artists ?? []).map((artist) => artist.name).join(', ')
}

//Маленькая подпись: у альбома исполнитель и год, у плейлиста автор
function getSubtitle(card: CatalogCard): string {
  if (card.type === 'artist') return 'Artist'
  if (card.type === 'playlist') return card.author || 'Playlist'
  return [getArtists(card), card.year].filter(Boolean).join(' · ') || 'Album'
}

//Просит у Google обложку 400 пикселей: s0 означает «огромный оригинал»
function getCover(url: string): string {
  return url.replace(/=s0$/, '=s400')
}

export default function SearchCards({ query, kind, onPick }: Props) {
  const { items, loading, failed, retry } = useCatalogCards(query, kind)

  //Ответ ещё не пришёл
  if (loading) {
    return (
      <div role="status">
        <EmptyState icon="search" title="Searching for it..." />
      </div>
    )
  }

  //Сервер ответил ошибкой
  if (failed) {
    return (
      <div role="alert">
        <EmptyState
          icon="search" title="Search failed" text="Failed :( Please try again."
          action={<button type="button" className="ln-btn" onClick={retry}>Try again</button>}
        />
      </div>
    )
  }

  //Ничего не нашлось
  if (items.length === 0) {
    return <EmptyState icon="search" title={`Nothing found for “${query}”:(`} />
  }

  return (
    <div className="sr-grid">
      {items.map((card) => (
        <button
          key={card.id}
          type="button"
          className={`sr-card sr-card--${card.type}`}
          onClick={() => onPick(`${getTitle(card)} ${getArtists(card)}`.trim())}
        >
          {/* no-referrer: иначе Google не отдаёт часть обложек */}
          {card.cover
            ? (
              <img
                className="sr-card__art" src={getCover(card.cover.url)} alt=""
                loading="lazy" referrerPolicy="no-referrer"
              />
            )
            : <span className="sr-card__art" />}
          <span className="sr-card__title">{getTitle(card)}</span>
          <span className="sr-card__sub">{getSubtitle(card)}</span>
        </button>
      ))}
    </div>
  )
}