import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  Menu,
  Radio,
  Search,
  Star,
  Trophy,
  UserRound,
} from 'lucide-react'
import { cn, todayLabel } from '../../lib/utils'
import { useFootballData } from '../../context/FootballDataContext'
import { useFavorites } from '../../context/FavoritesContext'
import { SearchPalette } from './SearchPalette'

export function TopBar({ onOpenNav }: { onOpenNav: () => void }) {
  const { liveMatches } = useFootballData()
  const { favoriteCount } = useFavorites()
  const [searchOpen, setSearchOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      } else if (event.key === '/' && !typing) {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!profileOpen) return
    const onClick = (event: MouseEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [profileOpen])

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink/80 backdrop-blur-xl">
        <div className="flex h-[72px] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onOpenNav}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-slate-300 transition hover:border-white/15 hover:text-white lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-0 text-left text-muted transition-all duration-200 hover:border-white/15 hover:bg-white/[0.05] active:scale-[0.98] sm:w-full sm:max-w-[380px] sm:justify-start sm:px-3.5"
            aria-label="Search FOOTLY"
          >
            <Search className="h-4 w-4 shrink-0 text-muted transition group-hover:text-accent" />
            <span className="hidden flex-1 truncate text-[12px] sm:block">
              Search teams, players, matches…
            </span>
            <kbd className="hidden shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-sans text-[9px] font-semibold text-muted sm:block">
              ⌘K
            </kbd>
          </button>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <Link
              to="/live"
              className="hidden items-center gap-2 rounded-xl border border-accent/20 bg-accent/[0.07] px-3 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-accent transition hover:bg-accent/15 md:flex"
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              {liveMatches.length} live
            </Link>

            <div className="hidden items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300 xl:flex">
              <CalendarDays className="h-3.5 w-3.5 text-muted" />
              {todayLabel()}
            </div>

            <Link
              to="/favorites"
              className="relative flex h-10 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] font-semibold text-slate-300 transition-all duration-200 hover:border-amber/25 hover:text-amber active:scale-[0.98] sm:px-3"
              aria-label={`${favoriteCount} favorites`}
            >
              <Star className="h-4 w-4" />
              <span className="hidden sm:inline">Favorites</span>
              <span className="tabular grid h-4 min-w-4 place-items-center rounded bg-white/[0.08] px-1 text-[9px] font-extrabold text-slate-200">
                {favoriteCount}
              </span>
            </Link>

            <div className="mx-0.5 hidden h-7 w-px bg-white/[0.07] sm:block" />

            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((current) => !current)}
                className={cn(
                  'flex items-center gap-2 rounded-xl p-1 pr-1 transition hover:bg-white/[0.04] sm:pr-2',
                  profileOpen && 'bg-white/[0.04]',
                )}
                aria-label="Open demo profile menu"
                aria-expanded={profileOpen}
              >
                <span className="relative grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-[#e0f7e8] to-[#8fd9ae] font-display text-[10px] font-extrabold text-[#0a1a10] ring-2 ring-white/10">
                  AM
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink bg-accent" />
                </span>
                <span className="hidden text-left xl:block">
                  <span className="block text-[11px] font-semibold leading-tight text-slate-200">Alex Morgan</span>
                  <span className="block text-[9px] font-medium uppercase tracking-[0.12em] text-muted">Demo</span>
                </span>
                <ChevronDown
                  className={cn('hidden h-3.5 w-3.5 text-muted transition sm:block', profileOpen && 'rotate-180')}
                />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.985 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 top-12 w-60 overflow-hidden rounded-xl border border-white/[0.09] bg-panel shadow-[0_24px_70px_-20px_rgba(0,0,0,.9)]"
                  >
                    <div className="border-b border-white/[0.06] px-4 py-3">
                      <p className="text-[12px] font-semibold text-white">Alex Morgan</p>
                      <p className="mt-0.5 text-[10px] text-muted">Demo account · no sign-in required</p>
                    </div>
                    <div className="p-1.5">
                      {[
                        { to: '/favorites', label: 'Your favorites', icon: Star },
                        { to: '/live', label: 'Live centre', icon: Radio },
                        { to: '/leagues', label: 'Browse leagues', icon: Trophy },
                        { to: '/analytics', label: 'Analytics hub', icon: BarChart3 },
                        { to: '/players', label: 'Player database', icon: UserRound },
                      ].map((item) => {
                        const Icon = item.icon
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={() => setProfileOpen(false)}
                            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12px] font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
                          >
                            <Icon className="h-3.5 w-3.5 text-muted" />
                            {item.label}
                          </Link>
                        )
                      })}
                    </div>
                    <div className="border-t border-white/[0.06] px-4 py-2.5">
                      <p className="text-[9px] font-medium uppercase tracking-[0.14em] text-muted">
                        Demo environment · frontend only
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  )
}
