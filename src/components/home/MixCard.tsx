// Карточка «Your Mixes» — как DailyMixCard в Liner desktop:
// квадратная обложка 175px с цветной заливкой, точечным узором, логотипом,
// надписью «MIX» и номером; под обложкой — название и артисты.

import type { DailyMix } from '../../types/home'
import { usePlayer } from '../../providers/player.context'
import Icon from '../ui/Icon'

export default function MixCard({ mix, index }: { mix: DailyMix; index: number }) {
  const { play, currentSong } = usePlayer()
  const active = currentSong != null && mix.songs.some((s) => s.id === currentSong.id)
  const number = mix.title.match(/\d+/)?.[0] ?? String(index + 1)

  return (
    <button
      type="button"
      className={`hm-mix${active ? ' is-active' : ''}`}
      onClick={() => play(mix.songs[0], mix.songs)}
      aria-label={`Play ${mix.title}: ${mix.description}`}
    >
      <span className="hm-mix__cover" style={{ ['--mix-hue' as string]: mix.hue }}>
        <img className="hm-mix__art" src={mix.artworkUrl} alt="" />
        <span className="hm-mix__wash" aria-hidden="true" />
        <span className="hm-mix__dots" aria-hidden="true" />
        <span className="hm-mix__logo" aria-hidden="true">L</span>
        <span className="hm-mix__label" aria-hidden="true">MIX</span>
        <span className="hm-mix__number" aria-hidden="true">{number}</span>
        <span className="hm-mix__play" aria-hidden="true"><Icon name="play" size={16} /></span>
      </span>
      <span className="hm-mix__title">{mix.title}</span>
      <span className="hm-mix__desc">{mix.description}</span>
    </button>
  )
}
