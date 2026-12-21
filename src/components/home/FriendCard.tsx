// Карточка «Друзі слухають»: аватар друга, статус и трек, который он слушает.

import type { FriendActivity } from '../../types/home'
import { usePlayer } from '../../providers/player.context'

function initials(name: string): string {
  return name.split(/\s+/).map((p) => p.charAt(0)).join('').slice(0, 2).toUpperCase()
}

function status(f: FriendActivity): string {
  if (f.state === 'now') return 'Listening now'
  const m = f.minutesAgo ?? 0
  return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`
}

export default function FriendCard({ friend, queue }: { friend: FriendActivity; queue: FriendActivity['song'][] }) {
  const { play } = usePlayer()
  const { song } = friend

  return (
    <button
      type="button" className="hm-friend"
      onClick={() => play(song, queue)}
      aria-label={`${friend.name}, ${status(friend)}: ${song.title} by ${song.artist}. Play`}
    >
      <span className="hm-friend__avatar" style={{ background: `hsl(${friend.hue} 55% 45%)` }} aria-hidden="true">
        {initials(friend.name)}
        {friend.state === 'now' && <span className="hm-friend__live" />}
      </span>
      <span className="hm-friend__text">
        <span className="hm-friend__name">{friend.name}</span>
        <span className={`hm-friend__status${friend.state === 'now' ? ' is-now' : ''}`}>{status(friend)}</span>
        <span className="hm-friend__song">
          <img src={song.artworkUrl} alt="" />
          <span>
            <span className="hm-friend__title">{song.title}</span>
            <span className="hm-friend__artist">{song.artist}</span>
          </span>
        </span>
      </span>
    </button>
  )
}
