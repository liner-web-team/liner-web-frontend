import { useCallback, useRef, useState } from 'react'
import { useClickOutside } from '../../hooks/useClickOutside'
import type { Song } from '../../types/music'
import type { PlaybackContext } from '../../types/playback-api'
import { usePlayer } from '../../providers/player.context'
import Icon from '../ui/Icon'

/** `queue` — the list Next/Previous move through after "Play now". */
export default function SongMenu({ song, queue, context }: { song: Song; queue?: Song[]; context?: PlaybackContext }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const ref = useRef<HTMLDivElement>(null)
  const { play, isSaved, toggleLibrary } = usePlayer()
  const saved = isSaved(song.id)

  useClickOutside(ref, open, close)

  return (
    <div
      className="ln-menu" ref={ref}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <button
        type="button" className="ln-icon-btn" aria-label={`More options for ${song.title}`}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
      >
        <Icon name="dots" />
      </button>
      {open && (
        <div className="ln-menu__panel" role="menu">
          <button type="button" role="menuitem" onClick={() => { play(song, queue ?? [song], context); setOpen(false) }}>Play now</button>
          <button type="button" role="menuitem" onClick={() => { toggleLibrary(song.id); setOpen(false) }}>
            {saved ? 'Remove from library' : 'Add to library'}
          </button>
        </div>
      )}
    </div>
  )
}
