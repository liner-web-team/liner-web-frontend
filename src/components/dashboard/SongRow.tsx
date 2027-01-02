import type { Song } from '../../types/music'
import type { PlaybackContext } from '../../types/playback-api'
import { formatTime } from '../../utils/formatTime'
import { usePlayer } from '../../providers/player.context'
import SongMenu from './SongMenu'

type Props = { song: Song; queue: Song[]; context?: PlaybackContext }

export default function SongRow({ song, queue, context }: Props) {
  const { play, currentSong } = usePlayer()
  const active = currentSong?.id === song.id
  const start = () => play(song, queue, context)

  return (
    <div
      className={`ln-row${active ? ' is-active' : ''}`}
      role="button" tabIndex={0}
      onClick={start}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start() } }}
    >
      {/* no-referrer: иначе Google не отдаёт часть обложек */}
      <img className="ln-row__art" src={song.artworkUrl} alt="" referrerPolicy="no-referrer" />
      <div className="ln-row__text">
        <span className="ln-row__title">{song.title}</span>
        <span className="ln-row__artist">{song.artist}</span>
      </div>
      <span className="ln-row__time">{formatTime(song.durationSec)}</span>
      <SongMenu song={song} queue={queue} context={context} />
    </div>
  )
}
