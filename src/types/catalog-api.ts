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