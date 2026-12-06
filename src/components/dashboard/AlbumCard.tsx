import type { ReactNode } from 'react'
import type { Song } from '../../types/music'
import { usePlayer } from '../../providers/player.context'

/** `meta` — optional extra line under the artist (e.g. save count). */
type Props = { song: Song; queue: Song[]; size?: 'md' | 'lg'; meta?: ReactNode }

export default function AlbumCard({ song, queue, size = 'md', meta }: Props) {
  const { play, currentSong } = usePlayer()
  return (
    <button
      type="button"
      className={`ln-card ln-card--${size}${currentSong?.id === song.id ? ' is-active' : ''}`}
      onClick={() => play(song, queue)}
    >
      <img className="ln-card__art" src={song.artworkUrl} alt={`${song.title} cover`} />
      <span className="ln-card__title">{song.title}</span>
      <span className="ln-card__artist">{song.artist}</span>
      {meta && <span className="ln-card__meta">{meta}</span>}
    </button>
  )
}
