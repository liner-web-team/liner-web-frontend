// Главный экран Liner Web (SCRUM-162). Пока работает на типизированных тестовых данных.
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

export default function HomePage() {
  const [params] = useSearchParams()
  const scenario = parseHomeScenario(params.get('demo'))
  const load = useMemo(() => homeLoaders(scenario), [scenario])

  return (
    // key: switching ?demo= remounts the sections so they load again
    <div className="hm" key={scenario}>
      <HomeHeader />

      <HomeSection
        id="recent" icon="clock" title="Recently played" subtitle="Pick up where you left off"
        load={load.recentlyPlayed} delayMs={400}
        empty={{ title: 'Nothing played yet', text: 'Songs you play will show up here.' }}
      >
        {(songs) => (
          <div className="ln-scroller">
            {songs.map((s) => <AlbumCard key={s.id} song={s} queue={songs} />)}
          </div>
        )}
      </HomeSection>

      <HomeSection
        id="mixes" icon="sparkle" title="Daily mixes" subtitle="Made for you, updated every day"
        load={load.dailyMixes} delayMs={550}
        empty={{ title: 'No mixes yet', text: 'Listen to a few songs and we’ll build mixes for you.' }}
      >
        {(mixes) => (
          <div className="ln-scroller hm-mixes">
            {mixes.map((m) => <MixCard key={m.id} mix={m} />)}
          </div>
        )}
      </HomeSection>

      <HomeSection
        id="wave" icon="wave" title="Wave" subtitle="Endless music that adapts to you"
        load={load.wave} delayMs={650}
        empty={{ title: 'Wave isn’t ready yet', text: 'It starts working after your first listens.' }}
      >
        {(stations) => <WaveHero stations={stations} />}
      </HomeSection>

      <HomeSection
        id="popular" icon="chart" title="Popular on Liner" subtitle="Top tracks this week"
        load={load.popular} delayMs={750} skeleton="rows"
        empty={{ title: 'The chart is empty', text: 'Check back later for this week’s top tracks.' }}
      >
        {(tracks) => <PopularList tracks={tracks} />}
      </HomeSection>

      <HomeSection
        id="saved" icon="heart" title="Most saved" subtitle="Songs people add to their library the most"
        load={load.mostSaved} delayMs={850}
        empty={{ title: 'No saved songs yet', text: 'Popular saves from the community will appear here.' }}
      >
        {(items) => {
          const queue = items.map((i) => i.song)
          return (
            <div className="ln-scroller">
              {items.map((i) => (
                <AlbumCard
                  key={i.song.id} song={i.song} queue={queue}
                  meta={<><Icon name="heart" size={13} /> {formatCount(i.saveCount)} saves</>}
                />
              ))}
            </div>
          )
        }}
      </HomeSection>

      <HomeSection
        id="friends" icon="users" title="Friends are listening" subtitle="What people you follow play"
        load={load.friends} delayMs={950}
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
