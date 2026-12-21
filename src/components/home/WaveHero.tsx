// Большой блок «My Wave» вверху главного экрана, как в Liner desktop:
// крупный заголовок в две строки, кнопка Play и настройка настроения.

import { useState } from 'react'
import type { WaveStation } from '../../types/home'
import { usePlayer } from '../../providers/player.context'
import Icon from '../ui/Icon'

export default function WaveHero({ stations }: { stations: WaveStation[] }) {
  const { play } = usePlayer()
  const [selectedId, setSelectedId] = useState(stations[0].id)
  const [tuning, setTuning] = useState(false)
  const station = stations.find((s) => s.id === selectedId) ?? stations[0]
  // "My Wave" → My / Wave; mood stations → Calm / Wave
  const firstWord = station.title.replace(/\s*Wave$/i, '') || station.mood

  return (
    <div className="hm-hero">
      <span className="hm-hero__dots" aria-hidden="true" />

      <p className="hm-hero__title" aria-hidden="true">
        <span>{firstWord}</span>
        <span className="hm-accent">Wave</span>
      </p>
      <p className="hm-sr">{firstWord} Wave. {station.description}</p>

      <div className="hm-hero__actions">
        <button
          type="button" className="hm-hero__play"
          onClick={() => play(station.songs[0], station.songs)}
          aria-label={`Play ${firstWord} Wave`}
        >
          <Icon name="play" size={14} /> Play
        </button>
        <button
          type="button" className={`hm-hero__tune${tuning ? ' is-on' : ''}`}
          aria-label="Wave settings" aria-expanded={tuning} aria-controls="wave-moods"
          onClick={() => setTuning((t) => !t)}
        >
          <Icon name="tune" size={18} />
        </button>
      </div>

      {tuning && (
        <div id="wave-moods" className="hm-hero__moods" role="radiogroup" aria-label="Wave mood">
          {stations.map((s) => (
            <button
              key={s.id} type="button" role="radio" aria-checked={s.id === station.id}
              className={`hm-chip${s.id === station.id ? ' is-on' : ''}`}
              onClick={() => setSelectedId(s.id)}
            >
              {s.mood}
            </button>
          ))}
        </div>
      )}

      <p className="hm-hero__note" role="note">
        <span className="hm-demo-badge">Demo data</span>
        <span>Sections use test data until the music catalog is connected</span>
      </p>
    </div>
  )
}
