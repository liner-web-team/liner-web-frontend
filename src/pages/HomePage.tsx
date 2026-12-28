// Главный экран Liner Web (SCRUM-162). Пока работает на типизированных тестовых данных.
// Структура как в Liner desktop (tryliner.tech): большой блок «My Wave», затем секции
// с двухцветными заголовками. Цвета — фиолетовая тема веб-версии.
// «Friends are listening» — дополнительная секция веб-версии (SCRUM-169).
// Сценарии для демонстрации: `/?demo=empty` — пустые секции, `/?demo=error` — ошибки.

import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

import { homeLoaders, parseHomeScenario } from '../data/mockHome'
import AlbumCard from '../components/dashboard/AlbumCard'
import FriendCard from '../components/home/FriendCard'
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
      {/* SCRUM-166 */}
      <HomeSection
        id="wave" icon="wave" title="Wave" hideHeading skeleton="hero"
        load={load.wave} delayMs={300}
        empty={{ title: 'Wave isn’t ready yet', text: 'It starts working after your first listens.' }}
      >
        {(stations) => <WaveHero stations={stations} />}
      </HomeSection>

      {/* SCRUM-165 */}
      <HomeSection
        id="mixes" icon="sparkle" title="Your" accent="Mixes"
        load={load.dailyMixes} delayMs={400}
        empty={{ title: 'No mixes yet', text: 'Listen to a few songs and we’ll build mixes for you.' }}
      >
        {(mixes) => (
          <div className="ln-scroller hm-mixes">
            {mixes.map((m, i) => <MixCard key={m.id} mix={m} index={i} />)}
          </div>
        )}
      </HomeSection>

      {/* SCRUM-167 «Популярно на Liner» = desktop «Listening right now» */}
      <HomeSection
        id="popular" icon="flame" title="Listening" accent="right now"
        load={load.popular} delayMs={600} skeleton="rows"
        empty={{ title: 'Nothing trending yet', text: 'Check back later for this week’s top tracks.' }}
      >
        {(tracks) => <PopularList tracks={tracks} />}
      </HomeSection>

      {/* SCRUM-164 «Нещодавно прослухані» = desktop «Jump back in» */}
      <HomeSection
        id="recent" icon="clock" title="Jump" accent="back in"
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
        id="most-listened" icon="trophy" title="Most listened" accent="of all time"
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
        id="saved" icon="bookmark" title="Most" accent="saved"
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

      {/* SCRUM-169 */}
      <HomeSection
        id="friends" icon="users" title="Friends are" accent="listening"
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
