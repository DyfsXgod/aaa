import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Trophy } from 'lucide-react'
import type { League } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { localizeCountry } from '../../lib/utils'
import { TiltCard } from '../ui/TiltCard'

export function LeagueCard({ league, teamCount }: { league: League; teamCount?: number }) {
  const { t } = useTranslation()
  const { teams } = useFootballData()
  const count = teamCount ?? teams.filter((team) => team.leagueId === league.id).length

  return (
    <TiltCard className="h-full" intensity={3}>
      <Link
        to={`/leagues/${league.id}`}
        className="card-hover card-spotlight group relative flex h-full min-h-[198px] flex-col overflow-hidden rounded-2xl border border-white/[0.07] p-5 shadow-card"
        style={{
          background: 'linear-gradient(158deg, rgba(20,32,43,0.96) 0%, rgba(12,19,27,0.985) 68%, rgba(9,14,20,0.99) 100%)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-80 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: `linear-gradient(90deg, ${league.accent}, ${league.secondary}, transparent 88%)` }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-25 blur-3xl transition-opacity duration-500 group-hover:opacity-55"
          style={{ background: league.accent }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-4 right-2 select-none font-display text-[76px] font-extrabold leading-none tracking-[-0.08em] text-white/[0.025] transition-colors duration-500 group-hover:text-white/[0.045]"
        >
          {league.code}
        </span>

        <div className="relative flex items-start justify-between gap-3">
          <span
            className="grid h-12 w-12 place-items-center rounded-xl border font-display text-sm font-extrabold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-transform duration-300 group-hover:scale-[1.05]"
            style={{
              borderColor: `${league.accent}40`,
              background: `linear-gradient(145deg, ${league.accent}24, ${league.secondary}14)`,
            }}
          >
            {league.code}
          </span>
          <span className="rounded-full border border-white/[0.07] bg-black/20 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
            {league.countryCode}
          </span>
        </div>

        <div className="relative mt-7 max-w-[86%]">
          <h3 className="font-display text-[19px] font-extrabold leading-tight tracking-[-0.025em] text-white transition-colors duration-300 group-hover:text-accent">
            {league.name}
          </h3>
          <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-muted">
            <Trophy className="h-3 w-3 text-cyan/70" />
            {league.season} · {t('common.clubs', { count })}
          </p>
        </div>

        <div className="relative mt-auto flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
          <span className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
            {localizeCountry(league.countryCode, league.country)}
          </span>
          <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300 transition-colors duration-300 group-hover:text-accent">
            {t('common.explore')}
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>
    </TiltCard>
  )
}
