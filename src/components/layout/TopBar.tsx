// Верхняя строка как в Liner desktop: кнопки «назад / вперёд».
// Заголовок страницы оставлен для экранных дикторов, визуально его заменяют заголовки разделов.

import { useLocation, useNavigate } from 'react-router'
import Icon from '../ui/Icon'

const titles: Record<string, string> = {
  '/': 'Home',
  '/search': 'Search',
  '/library': 'Library',
  '/settings': 'Settings',
  '/profile': 'Profile',
}

export default function TopBar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  return (
    <header className="ln-topbar">
      <div className="ln-topbar__nav">
        <button type="button" className="ln-icon-btn ln-icon-btn--sm" aria-label="Go back" onClick={() => navigate(-1)}>
          <Icon name="chevronLeft" size={18} />
        </button>
        <button type="button" className="ln-icon-btn ln-icon-btn--sm" aria-label="Go forward" onClick={() => navigate(1)}>
          <Icon name="chevronRight" size={18} />
        </button>
      </div>
      <h1 className="ln-sr">{titles[pathname] ?? 'Liner'}</h1>
    </header>
  )
}
