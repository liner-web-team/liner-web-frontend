// Контракты музыкального каталога Liner Web Backend.

export interface CatalogArtist {
  id?: string
  name: string
}

export interface CatalogAlbum {
  id: string
  title: string
}

export interface CatalogCover {
  url: string
  width?: number
  height?: number
}

export interface CatalogTrack {
  id: string
  title: string
  artists: CatalogArtist[]
  durationMs?: number
  album?: CatalogAlbum
  cover?: CatalogCover
  explicit?: boolean
  type: 'track'
}

export interface CatalogSearchResponse {
  items: CatalogTrack[]
}


//Что можно искать, кроме песен
export type CardKind = 'artist' | 'album' | 'playlist'

//Одна карточка в результатах: исполнитель, альбом или плейлист
export interface CatalogCard {
  id: string
  type: CardKind
  //Имя есть у исполнителя, а название — у альбома и плейлиста
  name?: string
  title?: string
  artists?: CatalogArtist[]
  author?: string
  year?: number
  cover?: CatalogCover
}

//Ответ сервера со списком карточек
export interface CatalogCardsResponse {
  items: CatalogCard[]
}