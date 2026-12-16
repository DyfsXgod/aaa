import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, CornerDownLeft, Search, Sparkles, X } from 'lucide-react'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, formatMatchDateLabel, localizeCountry } from '../../lib/utils'
import { TeamCrest } from '../ui/TeamCrest'
import { PlayerAvatar } from '../ui/PlayerAvatar'

interface Result {
  key: string
  label: string
  sublabel: string
  to: string
  type: 'Team' | 'Player' | 'League' | 'Match'
  render: () => ReactElement
}

function useSearchResults(query: string) {
  const { t } = useTranslation()
  const { leagues, matches, players, teams, getLeague, getTeam } = useFootballData()
  const q = query.trim().toLowerCase()

  return useMemo(() => {
    const groups: { title: string; results: Result[] }[] = []
    if (!q) {
      groups.push({
        title: t('search.quickLinks'),
        results: [
          {
            key: 'quick-live',
            label: t('search.liveCentre'),
            sublabel: t('search.liveSub'),
            to: '/live',
            type: 'Match',
            render: () => (
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/10 text-accent">
                <Sparkles className="h-4 w-4" />
              </span>
            ),
          },
          {
            key: 'quick-pl',
            label: t('search.premierLeague'),
            sublabel: t('search.standingsFixtures'),
            to: '/leagues/premier-league',
            type: 'League',
            render: () => (
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#3d195b]/60 text-[10px] font-extrabold text-white">
                PL
              </span>
            ),
          },
          {
            key: 'quick-analytics',
            label: t('search.leagueAnalytics'),
            sublabel: t('search.leagueAnalyticsSub'),
            to: '/analytics',
            type: 'League',
            render: () => (
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-400/10 text-sky-400">
                <Sparkles className="h-4 w-4" />
              </span>
            ),
          },
        ],
      })
      return groups
    }

    const teamResults = teams
      .filter((team) => `${team.name} ${team.city} ${team.code}`.toLowerCase().includes(q))
      .slice(0, 4)
      .map<Result>((team) => ({
        key: `team-${team.id}`,
        label: team.name,
        sublabel: `${team.city} · ${getLeague(team.leagueId).shortName}`,
        to: `/teams/${team.id}`,
        type: 'Team',
        render: () => <TeamCrest team={team} size="sm" />,
      }))

    const playerResults = players
      .filter((player) =>
        `${player.name} ${player.shortName} ${getTeam(player.teamId).name} ${player.position}`
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 5)
      .map<Result>((player) => ({
        key: `player-${player.id}`,
        label: player.name,
        sublabel: `${getTeam(player.teamId).shortName} · ${t(`position.${player.position}`)} · ${t('matches.goals', { count: player.stats.goals })}`,
        to: `/players/${player.id}`,
        type: 'Player',
        render: () => <PlayerAvatar player={player} size="sm" />,
      }))

    const leagueResults = leagues
      .filter((league) => `${league.name} ${league.country} ${league.code}`.toLowerCase().includes(q))
      .slice(0, 3)
      .map<Result>((league) => ({
        key: `league-${league.id}`,
        label: league.name,
        sublabel: `${localizeCountry(league.countryCode, league.country)} · ${league.season}`,
        to: `/leagues/${league.id}`,
        type: 'League',
        render: () => (
          <span
            className="grid h-8 w-8 place-items-center rounded-lg text-[9px] font-extrabold text-white"
            style={{ background: `linear-gradient(145deg, ${league.color}, ${league.secondary})` }}
          >
            {league.code}
          </span>
        ),
      }))

    const matchResults = matches
      .filter((match) => {
        const home = getTeam(match.homeTeamId)
        const away = getTeam(match.awayTeamId)
        return `${home.name} ${away.name} ${home.code} ${away.code}`.toLowerCase().includes(q)
      })
      .slice(0, 4)
      .map<Result>((match) => {
        const home = getTeam(match.homeTeamId)
        const away = getTeam(match.awayTeamId)
        return {
          key: `match-${match.id}`,
          label: `${home.shortName} ${match.homeScore} - ${match.awayScore} ${away.shortName}`,
          sublabel: `${getLeague(match.leagueId).shortName} · ${match.status === 'live' ? `${t('status.live')} ${match.minute}'` : formatMatchDateLabel(match.dateLabel)}`,
          to: `/matches/${match.id}`,
          type: 'Match',
          render: () => (
            <span className="flex h-8 w-8 items-center justify-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.04]">
              <TeamCrest team={home} size="xs" className="!h-4 !w-4 !rounded-[4px] !text-[5px]" />
              <TeamCrest team={away} size="xs" className="!h-4 !w-4 !rounded-[4px] !text-[5px]" />
            </span>
          ),
        }
      })

    if (teamResults.length) groups.push({ title: t('search.teams'), results: teamResults })
    if (playerResults.length) groups.push({ title: t('search.players'), results: playerResults })
    if (leagueResults.length) groups.push({ title: t('search.leagues'), results: leagueResults })
    if (matchResults.length) groups.push({ title: t('search.matches'), results: matchResults })
    return groups
  }, [q, leagues, matches, players, teams, getLeague, getTeam, t])
}

export function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const groups = useSearchResults(query)
  const flat = useMemo(() => groups.flatMap((group) => group.results), [groups])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  useEffect(() => {
    setActive(0)
  }, [query])

  const go = (to?: string) => {
    if (!to) return
    onClose()
    navigate(to)
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((current) => (flat.length ? (current + 1) % flat.length : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((current) => (flat.length ? (current - 1 + flat.length) % flat.length : 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      go(flat[active]?.to)
    }
  }

  let runningIndex = -1

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[9vh] sm:pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <button
            type="button"
            aria-label={t('search.closeAria')}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-white/[0.1] bg-panel shadow-[0_40px_120px_-30px_rgba(0,0,0,.95)]"
          >
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-4">
              <Search className="h-4 w-4 shrink-0 text-accent" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('search.placeholder')}
                className="h-14 w-full bg-transparent text-sm text-white outline-none placeholder:text-muted"
                aria-label={t('topbar.searchAria')}
              />
              <button
                type="button"
                onClick={onClose}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-white"
                aria-label={t('search.closeAria')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[52vh] overflow-y-auto p-2">
              {flat.length === 0 && (
                <div className="px-4 py-10 text-center">
                  <p className="text-sm font-semibold text-white">{t('search.noResults', { query })}</p>
                  <p className="mt-1 text-xs text-muted">{t('search.noResultsHint')}</p>
                </div>
              )}

              {groups.map((group) => (
                <div key={group.title} className="mb-1">
                  <p className="px-3 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.18em] text-muted">
                    {group.title}
                  </p>
                  {group.results.map((result) => {
                    runningIndex += 1
                    const index = runningIndex
                    return (
                      <button
                        key={result.key}
                        type="button"
                        onMouseEnter={() => setActive(index)}
                        onClick={() => go(result.to)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                          active === index ? 'bg-white/[0.06]' : 'hover:bg-white/[0.035]',
                        )}
                      >
                        {result.render()}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold text-slate-200">
                            {result.label}
                          </span>
                          <span className="block truncate text-[10px] text-muted">{result.sublabel}</span>
                        </span>
                        <span className="shrink-0 text-[9px] font-bold uppercase tracking-[0.12em] text-muted">
                          {t(({ Team: 'teams.clubLabel', Player: 'players.player', League: 'common.league', Match: 'search.match' } as const)[result.type])}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted" />
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2.5 text-[9px] font-medium uppercase tracking-[0.14em] text-muted">
              <span className="flex items-center gap-1.5">
                <CornerDownLeft className="h-3 w-3" /> {t('search.open')}
              </span>
              <span className="hidden sm:inline">{t('search.navigate')}</span>
              <span className="flex items-center gap-1.5">
                {t('search.close')} <span className="text-muted/50">{t('search.toClose')}</span>
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
