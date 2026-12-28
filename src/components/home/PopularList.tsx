// «Listening right now»: треки в несколько колонок, как в Liner desktop.
// Подсказка: место в чарте и число слушателей есть в данных (`rank`, `listeners`), если их понадобится показать.

import type { PopularTrack } from '../../types/home'
import SongRow from '../dashboard/SongRow'

export default function PopularList({ tracks }: { tracks: PopularTrack[] }) {
  const queue = tracks.map((t) => t.song)
  return (
    <ol className="hm-chart">
      {tracks.map((t) => (
        <li key={t.song.id} className="hm-chart__item">
          <SongRow song={t.song} queue={queue} />
        </li>
      ))}
    </ol>
  )
}
