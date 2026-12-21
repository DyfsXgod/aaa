import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Compass, Home, Radio, Trophy } from 'lucide-react'
import { Logo } from '../components/ui/Logo'

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center py-12 text-center">
      <div className="relative">

        <Logo compact imgClassName="h-14" />
      </div>
      <p className="mt-8 font-display text-[88px] font-extrabold leading-none tracking-tighter text-white/90 sm:text-[120px]">
        4<span className="text-accent">0</span>4
      </p>
      <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
        {t('notFound.title')}
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
        {t('notFound.text')}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[12px] font-bold text-ink transition hover:bg-accentStrong"
        >
          <Home className="h-4 w-4" />
          {t('notFound.backHome')}
        </Link>
        <Link
          to="/live"
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.035] px-4 py-2.5 text-[12px] font-semibold text-slate-200 transition hover:border-accent/25 hover:text-accent"
        >
          <Radio className="h-4 w-4" />
          {t('notFound.live')}
        </Link>
      </div>
      <div className="mt-10 flex flex-wrap items-center justify-center gap-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
        <Link to="/matches" className="flex items-center gap-1.5 transition hover:text-accent">
          <Compass className="h-3.5 w-3.5" />
          {t('notFound.matches')}
        </Link>
        <Link to="/leagues" className="flex items-center gap-1.5 transition hover:text-accent">
          <Trophy className="h-3.5 w-3.5" />
          {t('notFound.leagues')}
        </Link>
        <Link to="/analytics" className="flex items-center gap-1.5 transition hover:text-accent">
          {t('notFound.analytics')}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  )
}
