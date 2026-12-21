import { ArrowLeftRight, Flag, Goal, Square, Tv, Zap } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { Match, MatchEventType } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, localizeEventDetail } from '../../lib/utils'
import { TeamCrest } from '../ui/TeamCrest'
import { easeOut } from '../../lib/motion'

const eventMeta: Record<MatchEventType, { icon: typeof Goal; tone: string; label: string }> = {
  goal: { icon: Goal, tone: 'text-accent bg-accent/10 border-accent/20', label: 'timeline.goal' },
  yellow: { icon: Square, tone: 'text-amber bg-amber/10 border-amber/20', label: 'timeline.yellowCard' },
  red: { icon: Square, tone: 'text-danger bg-danger/10 border-danger/20', label: 'timeline.redCard' },
  sub: { icon: ArrowLeftRight, tone: 'text-sky-400 bg-sky-400/10 border-sky-400/20', label: 'timeline.substitution' },
  chance: { icon: Zap, tone: 'text-violet-400 bg-violet-400/10 border-violet-400/20', label: 'timeline.chance' },
  var: { icon: Tv, tone: 'text-slate-300 bg-white/5 border-white/10', label: 'timeline.var' },
  whistle: { icon: Flag, tone: 'text-muted bg-white/5 border-white/10', label: 'timeline.referee' },
}

export function MatchTimeline({ match, limit }: { match: Match; limit?: number }) {
  const { t } = useTranslation()
  const { getTeam } = useFootballData()
  const reduce = useReducedMotion()
  const events = [...match.events].sort((a, b) => b.minute - a.minute)
  const shown = typeof limit === 'number' ? events.slice(0, limit) : events

  if (shown.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-xs text-muted">
        {match.status === 'finished' ? t('timeline.noEventsFinished') : t('timeline.noEvents')}
      </p>
    )
  }

  return (
    <ol className="relative ml-2 space-y-4 border-l border-white/[0.08] pl-5">
      {shown.map((event, index) => {
        const meta = eventMeta[event.type]
        const Icon = meta.icon
        const team = getTeam(event.teamId)
        const fill = event.type === 'yellow' || event.type === 'red'

        return (
          <motion.li
            key={event.id}
            initial={reduce ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.28, delay: reduce ? 0 : Math.min(index * 0.04, 0.25), ease: easeOut }}
            className="group relative"
          >
            <span
              className={cn(
                'absolute -left-[30px] top-0 grid h-[22px] w-[22px] place-items-center rounded-full border bg-panel transition-transform duration-200 group-hover:scale-110',
                meta.tone,
              )}
              title={t(meta.label)}
            >
              <Icon className={cn('h-3 w-3', fill && 'fill-current')} />
            </span>
            <motion.div
              whileHover={reduce ? undefined : { x: 3 }}
              transition={{ duration: 0.18, ease: easeOut }}
              className="flex items-start justify-between gap-3 rounded-lg px-1.5 py-0.5 -mx-1.5 transition-colors duration-200 hover:bg-white/[0.03]"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="tabular text-[11px] font-extrabold text-accent">{event.minute}'</span>
                  <span className="text-[13px] font-semibold text-slate-200 transition-colors duration-200 group-hover:text-white">{event.player}</span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{t(meta.label)}</span>
                </div>
                {event.detail && <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{localizeEventDetail(event.detail)}</p>}
              </div>
              <span className="flex shrink-0 items-center gap-1.5">
                <span className="hidden text-[10px] font-medium text-muted sm:block">{team.shortName}</span>
                <TeamCrest team={team} size="xs" />
              </span>
            </motion.div>
          </motion.li>
        )
      })}
    </ol>
  )
}
