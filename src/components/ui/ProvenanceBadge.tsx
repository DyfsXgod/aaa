import { useTranslation } from 'react-i18next'
import type { DataOrigin, DataProvenance } from '../../lib/provenance'
import { cn } from '../../lib/utils'

const toneByKey: Record<string, string> = {
  verified: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
  real: 'border-accent/25 bg-accent/10 text-accent',
  derived: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  derivedReal: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  derivedVerified: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  demo: 'border-amber/25 bg-amber/10 text-amber',
  derivedDemo: 'border-amber/25 bg-amber/10 text-amber',
  derivedMixed: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
  unavailable: 'border-white/[0.08] bg-white/[0.03] text-muted',
}

export function ProvenanceBadge({
  provenance,
  status,
  origin = null,
  className,
}: {
  provenance?: DataProvenance
  status?: DataProvenance
  origin?: DataOrigin | null
  className?: string
}) {
  const { t } = useTranslation()
  const value = status ?? provenance ?? 'UNAVAILABLE'
  let key: keyof typeof toneByKey = 'unavailable'

  if (value === 'VERIFIED') key = 'verified'
  else if (value === 'REAL') key = 'real'
  else if (value === 'DEMO') key = 'demo'
  else if (value === 'DERIVED') {
    if (origin === 'REAL' || origin === null) key = 'derivedReal'
    else if (origin === 'DEMO') key = 'derivedDemo'
    else if (origin === 'MIXED') key = 'derivedMixed'
    else key = 'derived'
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[8px] font-bold uppercase leading-none tracking-[0.1em]',
        toneByKey[key],
        className,
      )}
    >
      {t(`teamDetail.teamAnalytics.provenance.${key}`)}
    </span>
  )
}
