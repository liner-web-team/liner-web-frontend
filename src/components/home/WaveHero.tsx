// Блок «Хвиля»: большая карточка запуска потока рекомендаций и выбор настроения.

import { useState } from 'react'
import type { WaveStation } from '../../types/home'
import { usePlayer } from '../../providers/player.context'
import Icon from '../ui/Icon'

const BARS = 24

export default function WaveHero({ stations }: { stations: WaveStation[] }) {
  const { play } = usePlayer()
  const [selectedId, setSelectedId] = useState(stations[0].id)
  const station = stations.find((s) => s.id === selectedId) ?? stations[0]

  return (
    <div className="hm-wave">
      <div className="hm-wave__bars" aria-hidden="true">
        {Array.from({ length: BARS }, (_, i) => (
          <span key={i} style={{ animationDelay: `${(i % 8) * -0.15}s` }} />
        ))}
      </div>

      <div className="hm-wave__body">
        <p className="hm-wave__eyebrow">Wave · {station.mood}</p>
        <h3 className="hm-wave__title">{station.title}</h3>
        <p className="hm-wave__desc">{station.description}</p>

        <button
          type="button" className="hm-wave__play"
          onClick={() => play(station.songs[0], station.songs)}
        >
          <Icon name="play" size={16} /> Start {station.title}
        </button>

        <div className="hm-wave__moods" role="radiogroup" aria-label="Wave mood">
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
      </div>
    </div>
  )
}
