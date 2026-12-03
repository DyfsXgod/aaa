import { Link } from 'react-router-dom'
import { Activity } from 'lucide-react'
import { Logo } from '../ui/Logo'

const links = [
  { label: 'Live centre', to: '/live' },
  { label: 'Matches', to: '/matches' },
  { label: 'Leagues', to: '/leagues' },
  { label: 'Teams', to: '/teams' },
  { label: 'Analytics', to: '/analytics' },
]

export function Footer() {
  return (
    <footer className="border-t border-white/[0.05] bg-black/20">
      <div className="mx-auto flex w-full max-w-[1560px] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              A frontend product prototype for football intelligence. Every score, table and statistic is
              simulated demo data — ready to be swapped for a live API layer.
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-5 gap-y-2">
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="text-[11px] font-semibold text-muted transition hover:text-accent"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex flex-col items-start justify-between gap-3 border-t border-white/[0.05] pt-5 text-[10px] text-muted/70 sm:flex-row sm:items-center">
          <span>© 2026 FOOTLY. Built for demonstration purposes.</span>
          <span className="flex items-center gap-1.5">
            <Activity className="h-3 w-3 text-accent" />
            Demo data · frontend only · no live providers connected
          </span>
        </div>
      </div>
    </footer>
  )
}
