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
    <TiltCard className="h-full" intensity={4}>
    <Link
      to={`/leagues/${league.id}`}
      className="card card-hover group relative flex min-h-[178px] h-full flex-col overflow-hidden p-5"
    >
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100" style={{ background: `${league.accent}33` }} />
      <div className="relative flex items-start justify-between">
        <span
          className="grid h-11 w-11 place-items-center rounded-xl border font-display text-sm font-extrabold text-white transition-transform duration-300 group-hover:scale-[1.05]"
          style={{
            borderColor: `${league.accent}33`,
            background: `${league.accent}14`,
          }}
        >
          {league.code}
        </span>
        <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
          {league.countryCode}
        </span>
      </div>

      <div className="relative mt-7">
        <h3 className="font-display text-lg font-extrabold leading-tight tracking-tight text-white transition-colors duration-300 group-hover:text-accent">{league.name}</h3>
        <p className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-muted">
          <Trophy className="h-3 w-3" />
          {league.season} · {t('common.clubs', { count })}
        </p>
      </div>

      <div className="relative mt-auto flex items-center justify-between border-t border-white/[0.06] pt-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{localizeCountry(league.countryCode, league.country)}</span>
        <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300 transition-colors duration-300 group-hover:text-accent">
          {t('common.explore')}
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
    </TiltCard>
  )
}
