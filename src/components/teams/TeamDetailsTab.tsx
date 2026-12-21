import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  Globe2,
  History,
  Landmark,
  MapPin,
  Trophy,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { League, Player, Team } from '../../types'
import { calculateAverageSquadAge } from '../../lib/teamMatches'
import { formatNumber, localizeCountry } from '../../lib/utils'
import { CountryFlag } from '../ui/CountryFlag'
import { FadeIn } from '../ui/FadeIn'
import { CoachAvatar } from './CoachAvatar'

function CardHeading({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: LucideIcon
  title: string
  subtitle?: string
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/15 bg-gradient-to-br from-accent/[0.14] to-accent/[0.03] text-accent">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <h3 className="font-display text-[15px] font-bold tracking-tight text-white">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
    </div>
  )
}

function ProfileItem({
  icon: Icon,
  label,
  children,
  note,
}: {
  icon: LucideIcon
  label: string
  children: ReactNode
  note?: string
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/[0.05] bg-gradient-to-b from-white/[0.035] to-white/[0.01] p-3.5">
      <div className="flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 shrink-0 text-accent/80" />
        <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">{label}</span>
      </div>
      <div className="mt-1.5 min-w-0 text-[13px] font-semibold leading-snug text-slate-100">{children}</div>
      {note && <div className="mt-1 text-[9px] leading-relaxed text-muted">{note}</div>}
    </div>
  )
}

export function TeamDetailsTab({
  team,
  league,
  squad,
}: {
  team: Team
  league: League
  squad: Player[]
}) {
  const { t } = useTranslation()
  const country = localizeCountry(league.countryCode, league.country)
  const averageAge = calculateAverageSquadAge(squad)
  const coachNationality = team.coachNationality
    ? localizeCountry(team.coachCountryCode ?? '', team.coachNationality)
    : null

  return (
    <div className="space-y-4">
      <FadeIn>
        <div className="card card-spotlight min-w-0 p-4 sm:p-5">
          <CardHeading
            icon={Building2}
            title={t('teamDetail.details.profile')}
            subtitle={t('teamDetail.details.profileNote')}
          />

          <div className="mt-4 grid min-w-0 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileItem icon={Globe2} label={t('teamDetail.details.country')}>
              <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5">
                <CountryFlag code={league.countryCode} title={country} />
                <span className="break-words">{country}</span>
              </span>
            </ProfileItem>

            <ProfileItem icon={MapPin} label={t('teamDetail.city')}>
              <span className="break-words">{team.city}</span>
            </ProfileItem>

            <ProfileItem icon={Landmark} label={t('teamDetail.stadium')}>
              <span className="break-words">{team.stadium}</span>
            </ProfileItem>

            <ProfileItem icon={Landmark} label={t('teamDetail.details.capacity')}>
              {team.capacity ? (
                <span className="tabular">{formatNumber(team.capacity)}</span>
              ) : (
                <span className="text-muted">—</span>
              )}
            </ProfileItem>

            <ProfileItem icon={History} label={t('teamDetail.founded')}>
              {team.founded > 0 ? <span className="tabular">{team.founded}</span> : <span className="text-muted">—</span>}
            </ProfileItem>

            <ProfileItem icon={Trophy} label={t('teamDetail.league')}>
              <Link
                to={`/leagues/${league.id}`}
                className="inline-flex min-w-0 flex-wrap items-center gap-1 transition hover:text-accent"
              >
                <span className="break-words">{league.name}</span>
                <ArrowUpRight className="h-3 w-3 shrink-0" />
              </Link>
            </ProfileItem>

            <div className="sm:col-span-2 lg:col-span-3">
              <ProfileItem
                icon={UserRound}
                label={t('teamDetail.headCoach')}
                note={team.coachPhotoUrl ? undefined : t('teamDetail.details.coachPhotoUnavailable')}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <CoachAvatar name={team.coach} photoUrl={team.coachPhotoUrl} size="md" />
                  <span className="min-w-0">
                    <span className="block break-words">{team.coach}</span>
                    {coachNationality && (
                      <span className="mt-0.5 block text-[10px] font-medium text-muted">{coachNationality}</span>
                    )}
                  </span>
                </span>
              </ProfileItem>
            </div>
          </div>
        </div>
      </FadeIn>

      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <FadeIn delay={0.04}>
          <div className="card card-spotlight h-full min-w-0 p-4 sm:p-5">
            <CardHeading icon={BookOpen} title={t('teamDetail.details.history')} />
            <p className="mt-4 text-[11px] leading-relaxed text-slate-300">
              {team.description ?? t('teamDetail.details.descriptionUnavailable')}
            </p>
          </div>
        </FadeIn>

        <FadeIn delay={0.06}>
          <div className="card card-spotlight h-full min-w-0 p-4 sm:p-5">
            <CardHeading icon={Wallet} title={t('teamDetail.details.squadProfile')} />
            <div className="mt-4 space-y-3">
              <div className="rounded-2xl border border-white/[0.05] bg-gradient-to-b from-white/[0.045] to-white/[0.01] p-3.5">
                <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                  {t('teamDetail.details.averageSquadAge')}
                </div>
                <div className="tabular mt-1.5 font-display text-2xl font-extrabold text-white">
                  {averageAge === null
                    ? '—'
                    : t('teamDetail.squad.ageYears', { age: formatNumber(averageAge, 1) })}
                </div>
                <p className="mt-1 text-[10px] text-muted">
                  {averageAge === null
                    ? t('teamDetail.details.noSquad')
                    : t('teamDetail.details.basedOnSquad', { count: squad.length })}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.05] bg-gradient-to-b from-white/[0.035] to-white/[0.01] p-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                    {t('teamDetail.details.squadValue')}
                  </span>
                  <span className="text-[13px] font-semibold text-muted">—</span>
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
                  {t('teamDetail.details.squadValueUnavailable')}
                </p>
              </div>
            </div>
          </div>
        </FadeIn>

        <FadeIn delay={0.08}>
          <div className="card card-spotlight h-full min-w-0 p-4 sm:p-5 md:col-span-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <CardHeading icon={Trophy} title={t('teamDetail.details.trophies')} />
                <p className="mt-3 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3.5 text-[10px] leading-relaxed text-muted">
                  {t('teamDetail.details.trophiesUnavailable')}
                </p>
              </div>
              <div className="min-w-0">
                <CardHeading icon={ArrowLeftRight} title={t('teamDetail.details.transfers')} />
                <p className="mt-3 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3.5 text-[10px] leading-relaxed text-muted">
                  {t('teamDetail.details.transfersUnavailable')}
                </p>
              </div>
            </div>
          </div>
        </FadeIn>
      </div>
    </div>
  )
}
