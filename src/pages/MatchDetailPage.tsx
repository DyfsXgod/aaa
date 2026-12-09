import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CalendarX,
  Check,
  Clock3,
  Flag,
  Goal,
  MapPin,
  Share2,
  Shield,
  Star,
  Trophy,
  Users,
} from 'lucide-react'
import { matchById, squadForTeam } from '../data'
import { useFootballData } from '../context/FootballDataContext'
import { cn, statusLabel } from '../lib/utils'
import { useFavorites } from '../context/FavoritesContext'
import { EmptyState } from '../components/ui/EmptyState'
import { FadeIn } from '../components/ui/FadeIn'
import { Scoreboard } from '../components/matches/Scoreboard'
import { MatchTimeline } from '../components/matches/MatchTimeline'
import { StatBar } from '../components/ui/StatBar'
import { SectionHeader } from '../components/ui/SectionHeader'
import { StandingTable } from '../components/leagues/StandingTable'
import { FormPills } from '../components/ui/FormPills'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { TeamCrest } from '../components/ui/TeamCrest'
import { LeagueBadge } from '../components/ui/LeagueBadge'

export function MatchDetailPage() {
  const { matchId = 'm-live-1' } = useParams()
  const navigate = useNavigate()
  const { getTeam, getLeague, matches, standings } = useFootballData()
  const { isMatchFavorite, toggleMatch } = useFavorites()
  const [copied, setCopied] = useState(false)

  const match = matches.find((item) => item.id === matchId) ?? matchById.get(matchId)

  if (!match) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <Link
            to="/matches"
            className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
          >
            <CalendarDays className="h-3 w-3" />
            All matches
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>

        <EmptyState
          icon={CalendarX}
          title="Match not found"
          description={`We couldn't find a match with the ID "${matchId}". It may have been removed or the link may be incorrect.`}
          action={{ label: 'Browse all matches', to: '/matches' }}
        />
      </div>
    )
  }

  const home = getTeam(match.homeTeamId)
  const away = getTeam(match.awayTeamId)
  const league = getLeague(match.leagueId)
  const favorite = isMatchFavorite(match.id)
  const played = match.status === 'live' || match.status === 'halftime' || match.status === 'finished'
  const homeStanding = (standings[match.leagueId] ?? []).find((row) => row.teamId === home.id)
  const awayStanding = (standings[match.leagueId] ?? []).find((row) => row.teamId === away.id)
  const homeSquad = [...squadForTeam(home.id)].sort((a, b) => b.stats.rating - a.stats.rating).slice(0, 3)
  const awaySquad = [...squadForTeam(away.id)].sort((a, b) => b.stats.rating - a.stats.rating).slice(0, 3)

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <div className="flex items-center gap-2">
          <Link
            to={`/leagues/${league.id}`}
            className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
          >
            <Trophy className="h-3 w-3" />
            {league.name}
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <Scoreboard
        match={match}
        actions={
          <>
            <button
              type="button"
              onClick={() => toggleMatch(match.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] transition',
                favorite
                  ? 'border-amber/25 bg-amber/10 text-amber'
                  : 'border-white/10 bg-white/[0.04] text-muted hover:text-amber',
              )}
            >
              <Star className={cn('h-3 w-3', favorite && 'fill-current')} />
              {favorite ? 'Saved' : 'Save'}
            </button>
            <button
              type="button"
              onClick={share}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-white"
            >
              {copied ? <Check className="h-3 w-3 text-accent" /> : <Share2 className="h-3 w-3" />}
              {copied ? 'Copied' : 'Share'}
            </button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {played ? (
            <FadeIn>
              <div className="card p-4 sm:p-5">
                <SectionHeader icon={Shield} title="Match stats" subtitle="Team comparison" className="mb-4" />
                <div className="space-y-4">
                  <StatBar label="Possession" home={match.stats.possession[0]} away={match.stats.possession[1]} suffix="%" />
                  <StatBar label="Shots" home={match.stats.shots[0]} away={match.stats.shots[1]} />
                  <StatBar label="Shots on target" home={match.stats.shotsOnTarget[0]} away={match.stats.shotsOnTarget[1]} />
                  <StatBar label="Expected goals" home={match.stats.xG[0]} away={match.stats.xG[1]} decimals={1} />
                  <StatBar label="Corners" home={match.stats.corners[0]} away={match.stats.corners[1]} />
                  <StatBar label="Fouls" home={match.stats.fouls[0]} away={match.stats.fouls[1]} />
                  <StatBar label="Offsides" home={match.stats.offsides[0]} away={match.stats.offsides[1]} />
                  <StatBar label="Yellow cards" home={match.stats.yellowCards[0]} away={match.stats.yellowCards[1]} />
                </div>
              </div>
            </FadeIn>
          ) : (
            <FadeIn>
              <div className="card p-4 sm:p-5">
                <SectionHeader icon={Shield} title="Season comparison" subtitle="How the two sides stack up" className="mb-4" />
                <div className="space-y-4">
                  <StatBar label="Points" home={homeStanding?.points ?? 0} away={awayStanding?.points ?? 0} />
                  <StatBar label="Goals for" home={homeStanding?.goalsFor ?? 0} away={awayStanding?.goalsFor ?? 0} />
                  <StatBar label="Goals against" home={homeStanding?.goalsAgainst ?? 0} away={awayStanding?.goalsAgainst ?? 0} />
                  <StatBar label="Wins" home={homeStanding?.won ?? 0} away={awayStanding?.won ?? 0} />
                  <StatBar label="Clean sheets" home={Math.max(0, 15 - Math.round((homeStanding?.goalsAgainst ?? 0) / 2))} away={Math.max(0, 15 - Math.round((awayStanding?.goalsAgainst ?? 0) / 2))} />
                </div>
                <div className="mt-5 grid gap-3 border-t border-white/[0.05] pt-4 sm:grid-cols-2">
                  {[home, away].map((team) => (
                    <div key={team.id} className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
                      <TeamCrest team={team} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-slate-200">{team.name}</p>
                        <p className="mt-0.5 text-[9px] text-muted">{team.coach}</p>
                      </div>
                      <FormPills form={team.form} size="xs" />
                    </div>
                  ))}
                </div>
              </div>
            </FadeIn>
          )}

          <FadeIn delay={0.05}>
            <div className="card p-4 sm:p-5">
              <SectionHeader
                icon={Goal}
                title={played ? 'Key events' : 'Match preview'}
                subtitle={played ? 'Goals, cards and substitutions' : 'What to watch'}
                className="mb-4"
              />
              {played ? (
                <MatchTimeline match={match} />
              ) : (
                <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6">
                  <p className="text-[12px] leading-relaxed text-slate-300">
                    {home.name} host {away.name} at {match.venue}. {home.name} arrive with{' '}
                    {home.form.filter((result) => result === 'W').length} wins from their last five, while{' '}
                    {away.name} have {away.form.filter((result) => result === 'W').length}. Kick-off is at{' '}
                    {match.time}.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link
                      to={`/teams/${home.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
                    >
                      <TeamCrest team={home} size="xs" />
                      {home.shortName} form
                    </Link>
                    <Link
                      to={`/teams/${away.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
                    >
                      <TeamCrest team={away} size="xs" />
                      {away.shortName} form
                    </Link>
                    <Link
                      to={`/leagues/${league.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
                    >
                      <LeagueBadge league={league} />
                      {league.code} table
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </FadeIn>

          <FadeIn delay={0.08}>
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-3.5">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Users className="h-4 w-4 text-accent" />
                  Key players
                </h3>
                <Link
                  to="/players"
                  className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
                >
                  Player database
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="grid gap-3 p-3 sm:grid-cols-2">
                {[
                  { team: home, players: homeSquad },
                  { team: away, players: awaySquad },
                ].map(({ team, players }) => (
                  <div key={team.id} className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
                    <Link
                      to={`/teams/${team.id}`}
                      className="mb-2 flex items-center gap-2 border-b border-white/[0.05] pb-2"
                    >
                      <TeamCrest team={team} size="xs" />
                      <span className="flex-1 truncate text-[11px] font-semibold text-slate-200">{team.name}</span>
                      <ArrowUpRight className="h-3 w-3 text-muted" />
                    </Link>
                    <div className="space-y-1">
                      {players.map((player) => (
                        <Link
                          key={player.id}
                          to={`/players/${player.id}`}
                          className="group flex items-center gap-2 rounded-lg px-1 py-1 transition hover:bg-white/[0.03]"
                        >
                          <PlayerAvatar player={player} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11px] font-medium text-slate-300 group-hover:text-white">
                              {player.shortName}
                            </span>
                            <span className="block text-[8px] text-muted">
                              {player.position} · {player.stats.goals}G {player.stats.assists}A
                            </span>
                          </span>
                          <span className="tabular text-[11px] font-bold text-accent">{player.stats.rating.toFixed(1)}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </FadeIn>
        </div>

        <aside className="space-y-4">
          <div className="card p-4">
            <SectionHeader icon={CalendarDays} title="Match info" className="mb-2" />
            <dl className="space-y-2 text-[11px]">
              {[
                { label: 'Competition', value: league.name },
                { label: 'Round', value: match.dateLabel },
                { label: 'Kick-off', value: match.time },
                { label: 'Status', value: statusLabel(match) },
                { label: 'Venue', value: match.venue },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3">
                  <dt className="shrink-0 text-muted">{item.label}</dt>
                  <dd className="truncate text-right font-semibold text-slate-200">{item.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5">
              <Clock3 className="h-3.5 w-3.5 text-accent" />
              <span className="text-[10px] text-muted">
                {played ? `Match clock: ${match.minute ? `${match.minute}'` : 'full-time'}` : 'Awaiting kick-off'}
              </span>
            </div>
          </div>

          <div className="card p-4">
            <SectionHeader icon={Flag} title="Form guide" subtitle="Last five matches" className="mb-2" />
            <div className="space-y-3">
              {[home, away].map((team) => (
                <div key={team.id} className="flex items-center gap-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-2">
                  <TeamCrest team={team} size="xs" />
                  <Link to={`/teams/${team.id}`} className="min-w-0 flex-1 truncate text-[11px] font-medium text-slate-300 hover:text-white">
                    {team.shortName}
                  </Link>
                  <FormPills form={team.form} size="xs" />
                </div>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <SectionHeader
              icon={Trophy}
              title="League table"
              subtitle={league.code}
              action={{ label: 'Full', to: `/leagues/${league.id}` }}
              className="mb-2"
            />
            <StandingTable
              rows={(standings[league.id] ?? []).slice(0, 6)}
              compact
              highlightTeamId={home.id}
            />
            <div className="mt-2 flex justify-end">
              <span className="text-[9px] text-muted">Home club highlighted</span>
            </div>
          </div>

          <div className="card p-4">
            <SectionHeader icon={MapPin} title="Travelling" className="mb-2" />
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Home</span>
                <span className="font-semibold text-slate-200">{home.city}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Away</span>
                <span className="font-semibold text-slate-200">{away.city}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Stadium</span>
                <span className="max-w-[180px] truncate text-right font-semibold text-slate-200">{match.venue}</span>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <TeamCrest team={home} size="sm" />
              <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">vs</span>
              <TeamCrest team={away} size="sm" />
              <Link
                to={`/teams/${away.id}`}
                className="ml-auto text-[10px] font-semibold text-muted transition hover:text-accent"
              >
                Club pages
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
