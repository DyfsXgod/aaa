import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'framer-motion'
import {
  BarChart3,
  CalendarDays,
  ChevronRight,
  Home,
  LogIn,
  Radio,
  Star,
  Trophy,
  UserPlus,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAuth } from '../../context/AuthContext'
import { useFootballData } from '../../context/FootballDataContext'
import { useFavorites } from '../../context/FavoritesContext'
import { getAvatarPresentation, getProfileDisplay } from '../../lib/profileData'
import { useCurrentProfile } from '../../lib/useCurrentProfile'
import { Logo } from '../ui/Logo'
import { TeamCrest } from '../ui/TeamCrest'
import { prefetchRoute } from '../../lib/pageLoaders'

interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
  badge?: string | number
}

const primaryNav: NavItem[] = [
  { label: 'nav.home', to: '/', icon: Home, end: true },
  { label: 'nav.live', to: '/live', icon: Radio },
  { label: 'nav.matches', to: '/matches', icon: CalendarDays },
  { label: 'nav.leagues', to: '/leagues', icon: Trophy },
  { label: 'nav.teams', to: '/teams', icon: Users },
  { label: 'nav.players', to: '/players', icon: UserRound },
  { label: 'nav.analytics', to: '/analytics', icon: BarChart3 },
]

function NavRow({ item, onNavigate }: { item: NavItem; onNavigate: () => void }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const Icon = item.icon
  const liveCount = item.to === '/live' && Number(item.badge) > 0
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      onMouseEnter={() => prefetchRoute(item.to)}
      onFocus={() => prefetchRoute(item.to)}
      className={({ isActive }) =>
        cn(
          'group relative flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-[13px] font-semibold transition-colors duration-200',
          isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <>
              <motion.span
                layoutId="sidebar-active-bg"
                className="border-orbit absolute inset-0 rounded-xl border border-accent/20 bg-[linear-gradient(90deg,rgba(0,255,102,0.13),rgba(34,211,238,0.035)_72%,transparent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 40 }}
              />
              <motion.span
                layoutId="sidebar-active-bar"
                className="absolute left-0 top-[calc(50%-0.75rem)] h-6 w-[3px] rounded-full bg-accent shadow-[0_0_16px_rgba(0,255,102,0.85)]"
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 40 }}
              />
            </>
          )}
          <span
            className={cn(
              'relative grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition-all duration-200',
              isActive
                ? 'scale-105 border-accent/20 bg-accent/10 text-accent shadow-[0_0_18px_-10px_rgba(0,255,102,0.7)]'
                : 'border-transparent text-muted group-hover:-rotate-3 group-hover:scale-110 group-hover:border-white/[0.07] group-hover:bg-white/[0.045] group-hover:text-slate-100',
            )}
          >
            <Icon className="h-[17px] w-[17px]" />
          </span>
          <span className="relative flex-1 truncate">{t(item.label)}</span>
          {item.badge !== undefined && (
            <span
              className={cn(
                'tabular relative rounded-md px-1.5 py-0.5 text-[9px] font-extrabold transition-colors duration-200',
                liveCount
                  ? 'bg-accent/[0.12] text-accent'
                  : isActive
                    ? 'bg-accent/15 text-accent'
                    : 'bg-white/[0.055] text-slate-400',
              )}
            >
              {item.badge}
            </span>
          )}
          <ChevronRight
            className={cn(
              'relative h-3.5 w-3.5 shrink-0 transition-all duration-200',
              isActive
                ? 'translate-x-0 text-accent opacity-100'
                : '-translate-x-1 text-muted opacity-0 group-hover:translate-x-0 group-hover:opacity-70',
            )}
          />
        </>
      )}
    </NavLink>
  )
}

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const { user, loading: authLoading } = useAuth()
  const { getTeam, liveMatches } = useFootballData()
  const { teamIds, favoriteCount } = useFavorites()
  const [avatarFailed, setAvatarFailed] = useState(false)
  const currentProfile = useCurrentProfile(user?.id ?? null, authLoading)
  const metadataName = (user?.user_metadata?.full_name as string | undefined)?.trim()
  const profileDisplay = getProfileDisplay({
    userId: user?.id ?? null,
    authLoading,
    profileState: currentProfile,
    metadataName,
    email: user?.email,
    fallbackName: t('profile.user'),
  })
  const avatarPresentation = getAvatarPresentation(profileDisplay, avatarFailed)
  const showUserCardSkeleton =
    authLoading || Boolean(user && profileDisplay.showSkeleton)
  const displayName = profileDisplay.displayName
  const initials = displayName.charAt(0).toUpperCase() || 'U'
  const avatarSrc =
    avatarPresentation.kind === 'image' ? avatarPresentation.src : null
  const followed = teamIds.slice(0, 4).map(getTeam)
  const navItems = primaryNav.map((item) =>
    item.to === '/live' ? { ...item, badge: liveMatches.length } : item,
  )

  useEffect(() => {
    setAvatarFailed(false)
  }, [profileDisplay.avatarUrl, user?.id])

  return (
    <>
      <button
        type="button"
        aria-label={t('nav.closeNav')}
        onClick={onClose}
        className={cn(
          'fixed inset-0 z-40 bg-black/70 backdrop-blur-sm transition-opacity duration-300 lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[278px] max-w-[86vw] flex-col overflow-hidden border-r border-white/[0.06] bg-[#080D12]/95 shadow-[24px_0_90px_-52px_rgba(0,0,0,0.95)] transition-transform duration-300 ease-out lg:w-[270px] lg:max-w-none lg:translate-x-0 lg:backdrop-blur-2xl',
          open ? 'translate-x-0 backdrop-blur-2xl' : '-translate-x-full',
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-52 bg-[radial-gradient(circle_at_12%_0%,rgba(0,255,102,0.11),transparent_64%)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-accent/25 via-cyan/10 to-transparent"
        />
        <span
          aria-hidden="true"
          className="premium-grid pointer-events-none absolute inset-x-0 top-0 h-64 opacity-40"
        />

        <div className="relative flex h-[76px] shrink-0 items-center justify-start border-b border-white/[0.055] px-5 pr-12 lg:pr-5">
          <Logo />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-muted transition hover:border-white/15 hover:bg-white/[0.06] hover:text-white lg:hidden"
            aria-label={t('nav.closeMenu')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="no-scrollbar relative flex-1 overflow-y-auto px-3 py-5">
          <div className="flex items-center gap-2 px-3 pb-2.5">
            <p className="text-[9px] font-bold uppercase tracking-[0.24em] text-muted/75">{t('nav.menu')}</p>
            <span className="h-px flex-1 bg-gradient-to-r from-white/[0.09] to-transparent" />
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => (
              <NavRow key={item.to} item={item} onNavigate={onClose} />
            ))}
          </nav>

          <div className="mt-7">
            <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
              <div className="flex items-center gap-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.24em] text-muted/75">{t('nav.yourSpace')}</p>
                <span className="h-px w-5 bg-white/[0.08]" />
              </div>
              <Link
                to="/favorites"
                onClick={onClose}
                onMouseEnter={() => prefetchRoute('/favorites')}
                onFocus={() => prefetchRoute('/favorites')}
                className="shrink-0 text-[9px] font-bold uppercase tracking-[0.08em] text-muted transition hover:text-accent"
              >
                {t('nav.saved', { count: favoriteCount })}
              </Link>
            </div>

            <div className="surface-quiet p-1.5">
              <Link
                to="/favorites"
                onClick={onClose}
                onMouseEnter={() => prefetchRoute('/favorites')}
                onFocus={() => prefetchRoute('/favorites')}
                className="group flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-[13px] font-semibold text-slate-300 transition hover:bg-white/[0.045] hover:text-white"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-amber/15 bg-amber/[0.07] text-amber transition-all duration-200 group-hover:scale-105 group-hover:border-amber/25 group-hover:shadow-[0_0_18px_-10px_rgba(251,191,36,0.6)]">
                  <Star className="h-[15px] w-[15px]" />
                </span>
                <span className="flex-1 truncate">{t('nav.favorites')}</span>
                <motion.span
                  key={favoriteCount}
                  initial={{ scale: 0.72, opacity: 0.6 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 26 }}
                  className="tabular rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-extrabold text-slate-300"
                >
                  {favoriteCount}
                </motion.span>
              </Link>

              <div className="mt-1 space-y-0.5">
                {followed.map((team) => (
                  <Link
                    key={team.id}
                    to={`/teams/${team.id}`}
                    onClick={onClose}
                    onMouseEnter={() => prefetchRoute(`/teams/${team.id}`)}
                    onFocus={() => prefetchRoute(`/teams/${team.id}`)}
                    className="group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-slate-400 transition hover:bg-white/[0.04] hover:text-slate-100"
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
                    className="block rounded-xl border border-dashed border-white/[0.09] px-3 py-3 text-[11px] leading-relaxed text-muted transition hover:border-cyan/30 hover:bg-cyan/[0.03] hover:text-slate-300"
                  >
                    {t('nav.followClub')}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="relative shrink-0 border-t border-white/[0.055] p-3">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan/15 to-transparent"
          />
          {showUserCardSkeleton ? (
            <div
              className="surface-quiet flex items-center gap-3 p-3"
              role="status"
              aria-label={t('account.profileLoading')}
            >
              <span className="skeleton h-10 w-10 shrink-0 rounded-full" aria-hidden="true" />
              <span className="min-w-0 flex-1" aria-hidden="true">
                <span className="skeleton block h-3 w-24 max-w-full rounded" />
                <span className="skeleton mt-2 block h-2.5 w-32 max-w-full rounded" />
              </span>
            </div>
          ) : user ? (
            <Link
              to="/account"
              onClick={onClose}
              onMouseEnter={() => prefetchRoute('/account')}
              onFocus={() => prefetchRoute('/account')}
              className="surface-quiet group flex items-center gap-3 p-3 transition hover:border-accent/25 hover:bg-white/[0.04]"
            >
              <span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-[#d9ffe8] via-[#7dffb0] to-[#22d3ee] font-display text-xs font-extrabold text-[#04120a] ring-2 ring-white/10">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt=""
                    width={40}
                    height={40}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  initials
                )}
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0b1118] bg-accent" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-semibold text-slate-100">{displayName}</span>
                <span className="block truncate text-[10px] text-muted">{user.email || t('profile.myAccount')}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-accent" />
            </Link>
          ) : (
            <div className="surface-elevated relative overflow-hidden p-3.5">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-accent/[0.08] blur-2xl"
              />
              <p className="relative text-[12px] font-semibold text-slate-100">{t('profile.guestTitle')}</p>
              <p className="relative mt-1 text-[11px] leading-relaxed text-slate-400">{t('profile.guestSubtitle')}</p>
              <div className="relative mt-3 space-y-2">
                <Link
                  to="/login"
                  onClick={onClose}
                  onMouseEnter={() => prefetchRoute('/login')}
                  onFocus={() => prefetchRoute('/login')}
                  className="btn btn-primary btn-sm w-full"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {t('auth.signIn')}
                </Link>
                <Link
                  to="/signup"
                  onClick={onClose}
                  onMouseEnter={() => prefetchRoute('/signup')}
                  onFocus={() => prefetchRoute('/signup')}
                  className="btn btn-secondary btn-sm w-full"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {t('auth.signUp')}
                </Link>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
