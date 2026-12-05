// Чарт «Популярно на Liner»: номер места, изменение позиции и строка трека.

import type { PopularTrack, Trend } from '../../types/home'
import { formatCount } from '../../utils/formatCount'
import SongRow from '../dashboard/SongRow'
import Icon from '../ui/Icon'

const trendLabel: Record<Trend, string> = {
  up: 'Moved up', down: 'Moved down', same: 'No change', new: 'New entry',
}

function TrendMark({ trend }: { trend: Trend }) {
  const label = <span className="hm-sr">{trendLabel[trend]}</span>
  if (trend === 'new') return <span className="hm-trend hm-trend--new" title={trendLabel.new}><span aria-hidden="true">NEW</span>{label}</span>
  if (trend === 'same') return <span className="hm-trend" title={trendLabel.same}><span aria-hidden="true">–</span>{label}</span>
  return (
    <span className={`hm-trend hm-trend--${trend}`} title={trendLabel[trend]}>
      <Icon name={trend === 'up' ? 'arrowUp' : 'arrowDown'} size={14} />{label}
    </span>
  )
}

export default function PopularList({ tracks }: { tracks: PopularTrack[] }) {
  const queue = tracks.map((t) => t.song)
  return (
    <ol className="ln-panel ln-two-col hm-chart">
      {tracks.map((t) => (
        <li key={t.song.id} className="hm-chart__item">
          <span className="hm-chart__rank">{t.rank}</span>
          <TrendMark trend={t.trend} />
          <SongRow song={t.song} queue={queue} />
          <span className="hm-chart__listeners" title="Listeners this week">
            {formatCount(t.listeners)}
          </span>
        </li>
      ))}
    </ol>
  )
}
