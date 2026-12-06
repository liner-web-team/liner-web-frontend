// Приветствие главного экрана с явной пометкой тестовых данных.

import { useCurrentUser } from '../../hooks/useAuth'

function greeting(hour: number): string {
  if (hour < 5) return 'Good night'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export default function HomeHeader() {
  const user = useCurrentUser()
  const name = user?.name?.trim()

  return (
    <header className="hm-header">
      <h2 className="hm-header__title">
        {greeting(new Date().getHours())}{name ? `, ${name}` : ''}
      </h2>
      <p className="hm-header__demo" role="note">
        <span className="hm-demo-badge">Demo data</span>
        Sections below use test data until the music catalog is connected.
      </p>
    </header>
  )
}
