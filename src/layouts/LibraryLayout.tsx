import { NavLink, Outlet } from 'react-router'
import Icon from '../components/ui/Icon'

export default function LibraryLayout() {
  return (
    <div>
      <h2 className="ln-heading">
        <Icon name="library" /> Your library
      </h2>

      <nav className="mb-6 flex flex-wrap gap-2" aria-label="Library navigation">
        <NavLink
          to="/library"
          end
          className={({ isActive }) =>
            `ln-btn${isActive ? ' ln-btn--dark' : ''}`
          }
        >
          Saved music
        </NavLink>

        <NavLink
          to="/library/history"
          className={({ isActive }) =>
            `ln-btn${isActive ? ' ln-btn--dark' : ''}`
          }
        >
          History
        </NavLink>
      </nav>

      <Outlet />
    </div>
  )
}