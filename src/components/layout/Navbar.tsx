import { useState } from 'react'
import { NavLink, Link } from 'react-router-dom'

const NAV_ITEMS = [
  { label: 'Item Shop', path: '/'          },
  { label: 'Map',       path: '/map'       },
  { label: 'Cosmetics', path: '/cosmetics' },
  { label: 'Stats',     path: '/stats'     },
  { label: 'Players',   path: '/islands'   },
  { label: 'News',      path: '/news'      },
  { label: 'Playlists', path: '/playlists' },
  { label: 'Status',    path: '/status'    },
]

const Navbar = () => {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-100 bg-[#0e0f13] border-b border-white/6">
        <div className="max-w-screen-2xl mx-auto px-4 lg:px-6 flex items-center justify-between h-14">

          {/* Wordmark */}
          <Link
            to="/"
            onClick={() => setMenuOpen(false)}
            className="font-display font-extrabold text-2xl uppercase tracking-tight text-white select-none"
          >
            FN<span className="text-[#00d4ff]">Hub</span>
          </Link>

          {/* Desktop links */}
          <div className="hidden md:flex items-stretch h-full">
            {NAV_ITEMS.map(item => (
              <NavLink
                key={item.path}
                to={item.path}
                end
                className={({ isActive }) =>
                  `relative flex items-center px-3.5 lg:px-4 font-display text-base font-bold uppercase tracking-wide transition-colors duration-150 ${
                    isActive ? 'text-white' : 'text-white/55 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {item.label}
                    <span
                      className={`absolute left-3.5 right-3.5 lg:left-4 lg:right-4 -bottom-px h-0.5 rounded-full bg-[#00d4ff] transition-opacity duration-150 ${
                        isActive ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  </>
                )}
              </NavLink>
            ))}
          </div>

          {/* Mobile menu button */}
          <button
            onClick={() => setMenuOpen(v => !v)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            className="md:hidden flex flex-col gap-1.5 p-2 -mr-2"
          >
            <span className={`block w-5 h-0.5 bg-white transition-all duration-300 ${menuOpen ? 'rotate-45 translate-y-2' : ''}`} />
            <span className={`block w-5 h-0.5 bg-white transition-all duration-300 ${menuOpen ? 'opacity-0' : ''}`} />
            <span className={`block w-5 h-0.5 bg-white transition-all duration-300 ${menuOpen ? '-rotate-45 -translate-y-2' : ''}`} />
          </button>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="md:hidden border-t border-white/6 bg-[#0e0f13] py-2">
            {NAV_ITEMS.map(item => (
              <NavLink
                key={item.path}
                to={item.path}
                end
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-5 py-3 font-display text-lg font-bold uppercase tracking-wide border-l-2 transition-colors ${
                    isActive
                      ? 'text-white border-[#00d4ff] bg-white/3'
                      : 'text-white/55 border-transparent hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>

      {/* Click outside to close the mobile menu */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}
    </>
  )
}

export default Navbar
