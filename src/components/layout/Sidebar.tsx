import { Link, NavLink } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  BarChart3,
  CalendarDays,
  ChevronRight,
  Home,
  Radio,
  Star,
  Trophy,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useFootballData } from '../../context/FootballDataContext'
import { useFavorites } from '../../context/FavoritesContext'
import { Logo } from '../ui/Logo'
import { TeamCrest } from '../ui/TeamCrest'

interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
  badge?: string | number
}

const primaryNav: NavItem[] = [
  { label: 'Home', to: '/', icon: Home, end: true },
  { label: 'Live', to: '/live', icon: Radio },
  { label: 'Matches', to: '/matches', icon: CalendarDays },
  { label: 'Leagues', to: '/leagues', icon: Trophy },
  { label: 'Teams', to: '/teams', icon: Users },
  { label: 'Players', to: '/players', icon: UserRound },
  { label: 'Analytics', to: '/analytics', icon: BarChart3 },
]

function NavRow({ item, onNavigate }: { item: NavItem; onNavigate: () => void }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors',
          isActive
            ? 'bg-accent/[0.09] text-white ring-1 ring-inset ring-accent/15'
            : 'text-slate-400 hover:bg-white/[0.035] hover:text-slate-200',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="sidebar-active"
              className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-accent"
              transition={{ type: 'spring', stiffness: 500, damping: 40 }}
            />
          )}
          <Icon className={cn('h-[17px] w-[17px] shrink-0', isActive ? 'text-accent' : 'text-muted')} />
          <span className="flex-1">{item.label}</span>
          {item.badge !== undefined && (
            <span
              className={cn(
                'tabular rounded-md px-1.5 py-0.5 text-[9px] font-extrabold',
                isActive ? 'bg-accent/15 text-accent' : 'bg-white/[0.06] text-slate-300',
              )}
            >
              {item.badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { getTeam, liveMatches } = useFootballData()
  const { teamIds, favoriteCount } = useFavorites()
  const followed = teamIds.slice(0, 4).map(getTeam)
  const navItems = primaryNav.map((item) =>
    item.to === '/live' ? { ...item, badge: liveMatches.length } : item,
  )

  return (
    <>
      <button
        type="button"
        aria-label="Close navigation"
        onClick={onClose}
        className={cn(
          'fixed inset-0 z-40 bg-black/65 backdrop-blur-sm transition-opacity duration-300 lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col border-r border-white/[0.06] bg-ink transition-transform duration-300 ease-out lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-white/[0.05] px-5">
          <Logo />
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="no-scrollbar flex-1 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 text-[9px] font-bold uppercase tracking-[0.22em] text-muted/70">Menu</p>
          <nav className="space-y-1">
            {navItems.map((item) => (
              <NavRow key={item.to} item={item} onNavigate={onClose} />
            ))}
          </nav>

          <div className="mt-7">
            <div className="flex items-center justify-between px-3 pb-2">
              <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-muted/70">Your space</p>
              <Link
                to="/favorites"
                onClick={onClose}
                className="text-[9px] font-bold text-muted transition hover:text-accent"
              >
                {favoriteCount} saved
              </Link>
            </div>
            <Link
              to="/favorites"
              onClick={onClose}
              className="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-slate-400 transition hover:bg-white/[0.035] hover:text-slate-200"
            >
              <Star className="h-[17px] w-[17px] text-muted" />
              <span className="flex-1">Favorites</span>
              <span className="tabular rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-extrabold text-slate-300">
                {favoriteCount}
              </span>
            </Link>
            <div className="mt-2 space-y-0.5">
              {followed.map((team) => (
                <Link
                  key={team.id}
                  to={`/teams/${team.id}`}
                  onClick={onClose}
                  className="group flex items-center gap-3 rounded-xl px-3 py-2 text-slate-400 transition hover:bg-white/[0.035] hover:text-slate-200"
                >
                  <TeamCrest team={team} size="xs" />
                  <span className="flex-1 truncate text-[12px] font-medium">{team.shortName}</span>
                  <ChevronRight className="h-3.5 w-3.5 text-muted/50 transition group-hover:translate-x-0.5 group-hover:text-accent" />
                </Link>
              ))}
              {followed.length === 0 && (
                <Link
                  to="/teams"
                  onClick={onClose}
                  className="block rounded-xl border border-dashed border-white/[0.08] px-3 py-3 text-[11px] leading-relaxed text-muted transition hover:border-accent/30 hover:text-slate-300"
                >
                  Follow a club to pin it here.
                </Link>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0 space-y-3 border-t border-white/[0.05] p-3">
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-accent">Demo workspace</span>
              <span className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-accent">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                Live
              </span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              Every score, table and stat in FOOTLY is simulated for this product preview.
            </p>
          </div>

          <Link
            to="/favorites"
            onClick={onClose}
            className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-white/[0.035]"
          >
            <span className="relative grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#e0f7e8] to-[#8fd9ae] font-display text-xs font-extrabold text-[#0a1a10] ring-2 ring-white/10">
              AM
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink bg-accent" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold text-slate-200">Alex Morgan</span>
              <span className="block truncate text-[9px] uppercase tracking-[0.14em] text-muted">Demo account</span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted" />
          </Link>
        </div>
      </aside>
    </>
  )
}
