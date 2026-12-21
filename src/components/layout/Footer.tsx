import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Activity, ArrowUpRight } from 'lucide-react'
import { Logo } from '../ui/Logo'

const links = [
  { label: 'footer.liveCentre', to: '/live' },
  { label: 'footer.matches', to: '/matches' },
  { label: 'footer.leagues', to: '/leagues' },
  { label: 'footer.teams', to: '/teams' },
  { label: 'footer.analytics', to: '/analytics' },
]

export function Footer() {
  const { t } = useTranslation()
  return (
    <footer className="relative border-t border-white/[0.055] bg-[#080D12]/55">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/20 to-transparent"
      />
      <div className="mx-auto flex w-full max-w-[1560px] flex-col gap-7 px-4 py-9 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-7 md:flex-row md:items-center">
          <div className="flex max-w-md flex-col items-start">
            <Logo />
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              {t('footer.description')}
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-5 gap-y-2.5">
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="group inline-flex items-center gap-1 text-[11px] font-semibold text-muted transition hover:text-accent"
              >
                {t(link.label)}
                <ArrowUpRight className="h-3 w-3 opacity-0 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100" />
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex flex-col items-start justify-between gap-3 border-t border-white/[0.055] pt-5 text-[10px] text-muted/70 sm:flex-row sm:items-center">
          <span>{t('footer.copyright')}</span>
          <span className="badge badge-muted normal-case tracking-[0.08em]">
            <Activity className="h-3 w-3 text-accent" />
            {t('footer.note')}
          </span>
        </div>
      </div>
    </footer>
  )
}
