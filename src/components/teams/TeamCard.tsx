import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Building2, MapPin } from 'lucide-react'
import type { Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { TeamCrest } from '../ui/TeamCrest'
import { FormPills } from '../ui/FormPills'
import { TiltCard } from '../ui/TiltCard'

export function TeamCard({ team }: { team: Team }) {
  const { t } = useTranslation()
  const { getLeague } = useFootballData()
  const league = getLeague(team.leagueId)

  return (
    <TiltCard className="h-full" intensity={5}>
    <Link
      to={`/teams/${team.id}`}
      className="card card-hover card-spotlight group relative flex h-full flex-col overflow-hidden p-4"
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/0 to-transparent transition-all duration-300 group-hover:via-accent/45" />
      <div className="flex items-start justify-between gap-3">
        <TeamCrest team={team} size="lg" glow className="transition-transform duration-300 group-hover:scale-[1.04] group-hover:-rotate-[2deg]" />
        <span
          className="rounded-full border border-white/[0.08] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.14em] transition-colors duration-300 group-hover:border-white/15"
          style={{ color: league.accent, background: `${league.accent}12` }}
        >
          {league.code}
        </span>
      </div>

      <div className="mt-4">
        <h3 className="truncate font-display text-[15px] font-bold text-white transition-colors duration-300 group-hover:text-accent">{team.name}</h3>
        <p className="mt-1 flex items-center gap-1 text-[10px] text-muted">
          <MapPin className="h-3 w-3" />
          {team.city}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.05] pt-3">
        <FormPills form={team.form} size="xs" />
        <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted transition-colors duration-300 group-hover:text-accent">
          {t('teams.clubLabel')}
          <ArrowUpRight className="h-3 w-3 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>

      <p className="mt-3 flex items-center gap-1 truncate text-[10px] text-muted/80">
        <Building2 className="h-3 w-3 shrink-0" />
        {team.stadium}
      </p>
    </Link>
    </TiltCard>
  )
}
