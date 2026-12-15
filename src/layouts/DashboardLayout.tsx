
// Общий Layout авторизованной части Liner Web Frontend.

import { Outlet } from 'react-router'
import { useCurrentUser } from '../hooks/useAuth'
import { PlayerProvider } from '../providers/player.context'
import Sidebar from '../components/layout/Sidebar'
import TopBar from '../components/layout/TopBar'
import MusicPlayer from '../components/player/MusicPlayer'
import '../styles/dashboard.css'

export default function DashboardLayout() {
  const userId = useCurrentUser()?.id ?? null

  return (
    // key: another account starts with its own player and library
    <PlayerProvider key={userId ?? 'guest'} userId={userId}>
      <div className="ln-app">
        <Sidebar />
        <main className="ln-main">
          <TopBar />
          <Outlet />
        </main>
        <MusicPlayer />
      </div>
    </PlayerProvider>
  )
}
