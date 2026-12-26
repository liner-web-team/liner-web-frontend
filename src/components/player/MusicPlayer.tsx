//Интерфейс глобального музыкального плеера.

import { formatTime } from '../../utils/formatTime'
import { usePlayer } from '../../providers/player.context'
import Icon from '../ui/Icon'

export default function MusicPlayer() {
  const p = usePlayer()
  const song = p.currentSong
  const canPlay = p.canPlay && !p.isLoading

  //Возможность повторной попытки воспроизведения.
  const canRetry =
    Boolean(song?.playbackTrackId) &&
    p.unavailable &&
    !p.isLoading

  return (
    <aside
      className="ln-player"
      aria-label="Music player"
      aria-busy={p.isLoading}
    >
      <div className="ln-player__info">
        {song ? (
          <>
            <img
              className="ln-player__art"
              src={song.artworkUrl}
                            //Без этого Google не отдаёт часть обложек
              referrerPolicy="no-referrer"
              alt=""
            />

            <div className="ln-player__text">
              <span className="ln-player__title">
                {song.title}
              </span>

              <span className="ln-player__artist">
                {song.artist}
              </span>
            </div>

            <button
              type="button"
              className={`ln-icon-btn ln-player__like${p.isSaved(song.id) ? ' is-liked' : ''}`}
              aria-label={p.isSaved(song.id) ? 'Remove from library' : 'Add to library'}
              aria-pressed={p.isSaved(song.id)}
              onClick={() => p.toggleLibrary(song.id)}
            >
              <Icon
                name="heart"
                size={18}
                filled={p.isSaved(song.id)}
              />
            </button>
          </>
        ) : (
          <span className="ln-player__empty">
            Pick a song to start
          </span>
        )}
      </div>

      <div className="ln-player__center">
        <div className="ln-player__controls">
          <button
            type="button"
            className={`ln-icon-btn${p.shuffle ? ' is-on' : ''}`}
            aria-label="Shuffle"
            aria-pressed={p.shuffle}
            onClick={p.toggleShuffle}
          >
            <Icon name="shuffle" />
          </button>

          <button
            type="button"
            className="ln-icon-btn"
            aria-label="Previous track"
            onClick={p.prev}
            disabled={!song}
          >
            <Icon name="prev" />
          </button>

          <button
            type="button"
            className="ln-play"
            aria-label={p.isPlaying ? 'Pause' : 'Play'}
            onClick={p.toggle}
            disabled={!canPlay && !canRetry}
          >
            <Icon
              name={p.isPlaying ? 'pause' : 'play'}
              size={18}
            />
          </button>

          <button
            type="button"
            className="ln-icon-btn"
            aria-label="Next track"
            onClick={p.next}
            disabled={!song}
          >
            <Icon name="next" />
          </button>

          <button
            type="button"
            className={`ln-icon-btn${p.repeat !== 'off' ? ' is-on' : ''}`}
            aria-label={`Repeat: ${p.repeat}`}
            onClick={p.cycleRepeat}
          >
            <Icon name="repeat" />

            {p.repeat === 'one' && (
              <span className="ln-badge">1</span>
            )}
          </button>
        </div>

        <div className="ln-player__bar">
          <span className="ln-player__time">
            {formatTime(p.progress)}
          </span>

          <input
            type="range"
            className="ln-range"
            aria-label="Seek"
            min={0}
            max={p.duration || 1}
            step={1}
            value={Math.min(p.progress, p.duration || 1)}
            disabled={!canPlay || p.duration <= 0}
            onChange={(e) => p.seek(Number(e.target.value))}
            style={{
              ['--fill' as string]: `${
                p.duration
                  ? Math.min(100, (p.progress / p.duration) * 100)
                  : 0
              }%`,
            }}
          />

          <span className="ln-player__time">
            {formatTime(p.duration)}
          </span>
        </div>

        {song && p.isLoading && (
          <span className="ln-player__note" role="status">
            Loading track...
          </span>
        )}

        {song && p.playbackError && !p.isLoading && (
          <span className="ln-player__note" role="alert">
            {p.playbackError}
          </span>
        )}

        {song &&
          p.unavailable &&
          !p.playbackError &&
          !p.isLoading && (
            <span className="ln-player__note" role="status">
              Playback unavailable for this track
            </span>
          )}
      </div>

      <div className="ln-player__volume">
        <Icon name="volume" />

        <input
          type="range"
          className="ln-range"
          aria-label="Volume"
          min={0}
          max={1}
          step={0.01}
          value={p.volume}
          onChange={(e) => p.setVolume(Number(e.target.value))}
          style={{
            ['--fill' as string]: `${p.volume * 100}%`,
          }}
        />
      </div>
    </aside>
  )
}