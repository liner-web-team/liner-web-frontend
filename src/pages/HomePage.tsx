// Главный экран Liner Web (SCRUM-162). Пока работает на типизированных тестовых данных.
// Порядок, названия и цвета иконок секций — как в Liner desktop (src/features/home).
// «Wave» и «Friends are listening» есть только в задачах Jira (SCRUM-166, SCRUM-169).
// Сценарии для демонстрации: `/?demo=empty` — пустые секции, `/?demo=error` — ошибки.

import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

import { homeLoaders, parseHomeScenario } from '../data/mockHome'
import AlbumCard from '../components/dashboard/AlbumCard'
import FriendCard from '../components/home/FriendCard'
import HomeHeader from '../components/home/HomeHeader'
import HomeSection from '../components/home/HomeSection'
import MixCard from '../components/home/MixCard'
import PopularList from '../components/home/PopularList'
import WaveHero from '../components/home/WaveHero'
import Icon from '../components/ui/Icon'
import { formatCount } from '../utils/formatCount'
import '../styles/home.css'

/** Section icon colours taken from Liner desktop (Tailwind palette there). */
const COLORS = {
  mixes: '#a78bfa', // violet-400
  wave: '#818cf8', // indigo-400
  listeningNow: '#f59e0b', // amber-500  (desktop: FireFill)
  jumpBackIn: '#38bdf8', // sky-400     (desktop: TimeFill)
  mostListened: '#eab308', // yellow-500 (desktop: TrophyFill)
  mostSaved: '#fb7185', // rose-400     (desktop: BookmarkFill)
  friends: '#34d399', // emerald-400
}

export default function HomePage() {
  const [params] = useSearchParams()
  const scenario = parseHomeScenario(params.get('demo'))
  const load = useMemo(() => homeLoaders(scenario), [scenario])

  return (
    // key: switching ?demo= remounts the sections so they load again
    <div className="hm" key={scenario}>
      <HomeHeader />

      {/* SCRUM-165 */}
      <HomeSection
        id="mixes" icon="sparkle" iconColor={COLORS.mixes} title="Your Mixes"
        subtitle="Fresh playlists curated around your favorite artists and genres"
        load={load.dailyMixes} delayMs={400}
        empty={{ title: 'No mixes yet', text: 'Listen to a few songs and we’ll build mixes for you.' }}
      >
        {(mixes) => (
          <div className="ln-scroller hm-mixes">
            {mixes.map((m, i) => <MixCard key={m.id} mix={m} index={i} />)}
          </div>
        )}
      </HomeSection>

      {/* SCRUM-166 (web only) */}
      <HomeSection
        id="wave" icon="wave" iconColor={COLORS.wave} title="Wave" subtitle="Endless music that adapts to you"
        load={load.wave} delayMs={500}
        empty={{ title: 'Wave isn’t ready yet', text: 'It starts working after your first listens.' }}
      >
        {(stations) => <WaveHero stations={stations} />}
      </HomeSection>

      {/* SCRUM-167 «Популярно на Liner» = desktop «Listening right now» */}
      <HomeSection
        id="popular" icon="flame" iconColor={COLORS.listeningNow} title="Listening right now"
        load={load.popular} delayMs={600} skeleton="rows"
        empty={{ title: 'Nothing trending yet', text: 'Check back later for this week’s top tracks.' }}
      >
        {(tracks) => <PopularList tracks={tracks} />}
      </HomeSection>

      {/* SCRUM-164 «Нещодавно прослухані» = desktop «Jump back in» */}
      <HomeSection
        id="recent" icon="clock" iconColor={COLORS.jumpBackIn} title="Jump back in"
        load={load.recentlyPlayed} delayMs={700}
        empty={{ title: 'Nothing played yet', text: 'Songs you play will show up here.' }}
      >
        {(songs) => (
          <div className="ln-scroller">
            {songs.map((s) => <AlbumCard key={s.id} song={s} queue={songs} />)}
          </div>
        )}
      </HomeSection>

      {/* desktop «Most listened of all time» */}
      <HomeSection
        id="most-listened" icon="trophy" iconColor={COLORS.mostListened} title="Most listened of all time"
        load={load.mostListened} delayMs={800}
        empty={{ title: 'No listening history yet', text: 'Your top songs will build up over time.' }}
      >
        {(songs) => (
          <div className="ln-scroller">
            {songs.map((s) => <AlbumCard key={s.id} song={s} queue={songs} />)}
          </div>
        )}
      </HomeSection>

      {/* SCRUM-168 */}
      <HomeSection
        id="saved" icon="bookmark" iconColor={COLORS.mostSaved} title="Most saved"
        load={load.mostSaved} delayMs={900}
        empty={{ title: 'No saved songs yet', text: 'Popular saves from the community will appear here.' }}
      >
        {(items) => {
          const queue = items.map((i) => i.song)
          return (
            <div className="ln-scroller">
              {items.map((i) => (
                <AlbumCard
                  key={i.song.id} song={i.song} queue={queue}
                  meta={<><Icon name="bookmark" size={12} /> {formatCount(i.saveCount)} saves</>}
                />
              ))}
            </div>
          )
        }}
      </HomeSection>

      {/* SCRUM-169 (web only) */}
      <HomeSection
        id="friends" icon="users" iconColor={COLORS.friends} title="Friends are listening"
        load={load.friends} delayMs={1000}
        empty={{ title: 'No friend activity', text: 'Follow friends to see what they’re listening to.' }}
      >
        {(friends) => {
          const queue = friends.map((f) => f.song)
          return (
            <div className="hm-friends">
              {friends.map((f) => <FriendCard key={f.id} friend={f} queue={queue} />)}
            </div>
          )
        }}
      </HomeSection>
    </div>
  )
}
