import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  BarChart3,
  Crosshair,
  LayoutGrid,
  Shield,
  Split,
  type LucideIcon,
} from 'lucide-react'
import type { PlayerSeasonStatMetrics, PlayerSeasonStatsDto } from '../../types'
import {
  resolvePlayerStatSections,
  unavailableReasonTranslationKey,
  type PlayerDisplayMode,
  type PlayerStatsSectionId,
} from '../../lib/playerStats'
import { hasMetricValue } from '../../lib/provenance'
import { AnimatedNumber } from '../ui/AnimatedNumber'
import { ProvenanceBadge } from '../ui/ProvenanceBadge'
import { SectionHeader } from '../ui/SectionHeader'
import { cn } from '../../lib/utils'

const SECTION_ICONS: Record<PlayerStatsSectionId, LucideIcon> = {
  overview: LayoutGrid,
  attacking: Crosshair,
  passing: Split,
  defending: Shield,
  discipline: Activity,
}

export function PlayerStatisticsPanel({
  metrics,
  season,
  stats,
}: {
  metrics: PlayerSeasonStatMetrics
  season: string
  stats: PlayerSeasonStatsDto | null
}) {
  const { t } = useTranslation()
  const [sectionId, setSectionId] = useState<PlayerStatsSectionId>('overview')
  const [mode, setMode] = useState<PlayerDisplayMode>('total')

  const sections = useMemo(() => resolvePlayerStatSections(metrics, mode), [metrics, mode])
  const activeSection = sections.find((section) => section.id === sectionId) ?? sections[0]

  const hasAnyAvailable = Object.values(metrics).some((metric) => hasMetricValue(metric))
  const sourceNote = useMemo(() => {
    if (!hasAnyAvailable) return t('playerDetail.source.unavailable')
    if (stats?.provider) {
      return t('playerDetail.source.externalProvider', { provider: stats.provider })
    }
    if (stats?.source === 'verified-local-dataset' || metrics.goals.source === 'verified-local-dataset') {
      const date = stats?.verifiedAt ?? metrics.goals.verifiedAt
      return date
        ? t('playerDetail.source.localVerifiedAt', { date: date.slice(0, 10) })
        : t('playerDetail.source.localVerified')
    }
    return t('playerDetail.source.mixed')
  }, [hasAnyAvailable, metrics.goals.source, metrics.goals.verifiedAt, stats, t])

  return (
    <section className="card p-4" aria-labelledby="player-statistics-heading">
      <SectionHeader
        icon={BarChart3}
        title={t('playerDetail.statisticsTitle')}
        titleId="player-statistics-heading"
        subtitle={t('playerDetail.statisticsSubtitle', { season })}
        className="mb-3"
      />

      <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex min-w-0 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label={t('playerDetail.sectionTabsAria')}
        >
          {sections.map((section) => {
            const Icon = SECTION_ICONS[section.id]
            const active = section.id === activeSection.id
            return (
              <button
                key={section.id}
                type="button"
                role="tab"
                id={`player-stats-tab-${section.id}`}
                aria-selected={active}
                aria-controls={`player-stats-panel-${section.id}`}
                onClick={() => setSectionId(section.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] transition',
                  active
                    ? 'border-accent/25 bg-accent/10 text-accent'
                    : 'border-white/[0.06] bg-white/[0.02] text-muted hover:border-white/[0.12] hover:text-slate-200',
                )}
              >
                <Icon className="h-3 w-3" />
                {t(section.titleKey)}
              </button>
            )
          })}
        </div>

        <div
          className="inline-flex shrink-0 self-start rounded-lg border border-white/[0.07] bg-white/[0.02] p-0.5 sm:self-auto"
          role="group"
          aria-label={t('playerDetail.modeToggleAria')}
        >
          {(['total', 'per90'] as PlayerDisplayMode[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setMode(option)}
              aria-pressed={mode === option}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] transition',
                mode === option
                  ? 'bg-accent/15 text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
                  : 'text-muted hover:text-slate-200',
              )}
            >
              {t(option === 'total' ? 'playerDetail.total' : 'playerDetail.per90Short')}
            </button>
          ))}
        </div>
      </div>

      <div
        key={`${activeSection.id}-${mode}`}
        id={`player-stats-panel-${activeSection.id}`}
        role="tabpanel"
        aria-labelledby={`player-stats-tab-${activeSection.id}`}
        className="mt-2"
      >
        <div className="divide-y divide-white/[0.04]">
          {activeSection.rows.map((row) => {
            const metric = row.metric
            const available = hasMetricValue(metric)
            const per90Applied = mode === 'per90' && row.per90Eligible
            const reasonKey = unavailableReasonTranslationKey(metric.unavailableReason)
            return (
              <div
                key={row.id}
                className="flex min-w-0 items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="break-words text-[11px] font-medium leading-tight text-slate-300">
                    {t(row.labelKey)}
                    {per90Applied && available && (
                      <span className="ml-1 text-[9px] font-semibold text-muted">
                        {t('playerDetail.per90Suffix')}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[9px] leading-snug text-muted">
                    {available ? (
                      <span>
                        {per90Applied
                          ? t('playerDetail.per90FormulaNote')
                          : t('playerDetail.metricAvailableNote')}
                      </span>
                    ) : (
                      <span title={t('playerDetail.unavailableTitle')}>{t(reasonKey)}</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ProvenanceBadge status={metric.status} origin={metric.origin} />
                  <span
                    className={cn(
                      'tabular min-w-[3.25rem] text-right font-display text-[15px] font-extrabold',
                      available ? 'text-white' : 'text-muted/70',
                    )}
                  >
                    {available ? (
                      <AnimatedNumber
                        value={metric.value}
                        decimals={row.displayDecimals}
                        duration={0.8}
                        suffix={row.suffix ?? ''}
                      />
                    ) : (
                      '—'
                    )}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-1.5 border-t border-white/[0.05] pt-3 text-[10px] leading-relaxed text-muted sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <p>{sourceNote}</p>
        <p className="max-w-xl sm:text-right">{t('playerDetail.statsFootnote')}</p>
      </div>
    </section>
  )
}
