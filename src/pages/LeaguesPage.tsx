import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, ChevronRight, Goal, Layers, Star, Trophy } from 'lucide-react'
import { easeOut } from '../lib/motion'
import { leaguePlayerCounts, leagueTopScorers } from '../data/playerHighlights'
import { useFootballData } from '../context/FootballDataContext'
import { cn, localizeCountry, localizeLeagueDescription } from '../lib/utils'
import { PageHeader } from '../components/ui/PageHeader'
import { FadeIn } from '../components/ui/FadeIn'
import { SectionHeader } from '../components/ui/SectionHeader'
import { FilterChips } from '../components/ui/FilterChips'
import { LeagueCard } from '../components/leagues/LeagueCard'
import { StandingTable } from '../components/leagues/StandingTable'
import { ScorerRow } from '../components/players/ScorerRow'

export function LeaguesPage() {
  const { t } = useTranslation()
  const { leagues, matches, standings, teams } = useFootballData()
  const [selected, setSelected] = useState(leagues[0].id)
  const reduce = useReducedMotion()
  const league = leagues.find((item) => item.id === selected) ?? leagues[0]
  const rows = standings[league.id] ?? []
  const scorers = leagueTopScorers[league.id] ?? []

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('leagues.kicker')}
        title={t('leagues.title')}
        description={t('leagues.description')}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300">
            <Trophy className="h-3.5 w-3.5 text-accent" />
            {t('common.season')} 2026/27
          </span>
        }
      >
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
          {[
            { label: t('common.competitions'), value: leagues.length },
            { label: t('common.clubs'), value: teams.length },
            { label: t('leagues.fixtures'), value: matches.length },
            { label: t('common.players'), value: leaguePlayerCounts[league.id] ?? 0 },
          ].map((item) => (
            <span key={item.label}>
              <span className="tabular mr-1.5 font-display text-sm font-extrabold text-white">{item.value}</span>
              {item.label}
            </span>
          ))}
        </div>
      </PageHeader>

      <FadeIn>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {leagues.map((item) => (
            <LeagueCard key={item.id} league={item} />
          ))}
        </div>
      </FadeIn>

      <FadeIn delay={0.08}>
        <SectionHeader
          icon={Layers}
          title={t('leagues.standingsSnapshot')}
          subtitle={t('leagues.standingsSnapshotSub')}
          action={{ label: t('common.allTeams'), to: '/teams' }}
        />
        <div className="mb-4">
          <FilterChips
            options={leagues.map((item) => ({ value: item.id, label: item.code }))}
            value={selected}
            onChange={setSelected}
          />
        </div>

        <motion.div
          key={selected}
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: easeOut }}
          className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]"
        >
          <div className="card overflow-hidden">
            <div className="relative overflow-hidden border-b border-white/[0.06] px-4 py-4">
              <div className="relative flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="grid h-10 w-10 place-items-center rounded-xl border font-display text-[11px] font-extrabold text-white"
                    style={{ borderColor: `${league.accent}33`, background: `${league.accent}14` }}
                  >
                    {league.code}
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-white">{league.name}</h3>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                      {localizeCountry(league.countryCode, league.country)} · {league.season}
                    </p>
                  </div>
                </div>
                <Link
                  to={`/leagues/${league.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-200 transition hover:bg-white/[0.07]"
                >
                  {t('common.openLeague')}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
            <div className="p-3">
              <StandingTable rows={rows} highlightTop={4} />
              <div className="mt-3 flex items-center justify-between border-t border-white/[0.05] px-2 pt-3 text-[10px] text-muted">
                <span>{t('leagues.topFour')}</span>
                <Link
                  to={`/leagues/${league.id}?tab=standings`}
                  className="flex items-center gap-1 font-semibold text-slate-300 transition hover:text-accent"
                >
                  {t('leagues.fullStandings')}
                  <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>

          <div className="card p-4">
            <SectionHeader
              icon={Goal}
              title={t('leagues.topScorers')}
              subtitle={league.shortName}
              action={{ label: t('common.allPlayers'), to: '/players' }}
              className="mb-2"
            />
            <div className="space-y-0.5">
              {scorers.map((player, index) => (
                <ScorerRow key={player.id} player={player} rank={index + 1} metric="goals" />
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                <Star className="h-3 w-3 text-amber" />
                {t('leagues.competitionNote')}
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{localizeLeagueDescription(league.id, league.description)}</p>
            </div>
          </div>
        </motion.div>
      </FadeIn>

      <FadeIn delay={0.12}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {leagues.slice(0, 3).map((item) => (
            <Link
              key={item.id}
              to={`/leagues/${item.id}`}
              className={cn(
                'card card-hover card-spotlight group flex items-center gap-3 p-4',
                item.id === selected && 'card-active',
              )}
            >
              <span
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/10 font-display text-[11px] font-extrabold text-white"
                style={{ background: `linear-gradient(145deg, ${item.color}, ${item.secondary})` }}
              >
                {item.code}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-sm font-bold text-white">{item.name}</span>
                <span className="block text-[10px] text-muted">
                  {localizeCountry(item.countryCode, item.country)} · {t('leagues.clubsTracked', { count: standings[item.id]?.length ?? 0 })}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-accent" />
            </Link>
          ))}
        </div>
      </FadeIn>
    </div>
  )
}
