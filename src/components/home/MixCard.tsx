// Карточка «Щоденний мікс»: большая обложка с названием поверх неё.

import type { DailyMix } from '../../types/home'
import { usePlayer } from '../../providers/player.context'
import Icon from '../ui/Icon'

export default function MixCard({ mix }: { mix: DailyMix }) {
  const { play, currentSong } = usePlayer()
  const active = currentSong != null && mix.songs.some((s) => s.id === currentSong.id)

  return (
    <button
      type="button"
      className={`hm-mix${active ? ' is-active' : ''}`}
      onClick={() => play(mix.songs[0], mix.songs)}
      aria-label={`Play ${mix.title}: ${mix.description}`}
    >
      <img className="hm-mix__art" src={mix.artworkUrl} alt="" />
      <span className="hm-mix__shade" aria-hidden="true" />
      <span className="hm-mix__play" aria-hidden="true"><Icon name="play" size={18} /></span>
      <span className="hm-mix__text">
        <span className="hm-mix__title">{mix.title}</span>
        <span className="hm-mix__desc">{mix.description}</span>
        <span className="hm-mix__count">{mix.songs.length} songs</span>
      </span>
    </button>
  )
}
