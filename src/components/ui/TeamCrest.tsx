import { useEffect, useState, type CSSProperties } from 'react'
import type { Team } from '../../types'
import { getTeamLogoSources } from '../../data/images'
import { cn } from '../../lib/utils'

const sizes = {
  xs: 'h-6 w-6 rounded-md text-[8px]',
  sm: 'h-8 w-8 rounded-lg text-[9px]',
  md: 'h-10 w-10 rounded-xl text-[11px]',
  lg: 'h-14 w-14 rounded-2xl text-sm',
  xl: 'h-20 w-20 rounded-[24px] text-lg',
}

interface TeamCrestProps {
  team: Team
  size?: keyof typeof sizes
  className?: string
  glow?: boolean
}

export function TeamCrest({ team, size = 'md', className, glow = false }: TeamCrestProps) {
  const sources = getTeamLogoSources(team.id, team.logoUrl)
  const [sourceIndex, setSourceIndex] = useState(0)
  const src = sources[sourceIndex]

  useEffect(() => {
    setSourceIndex(0)
  }, [team.id, team.logoUrl])

  const style: CSSProperties = {
    background: `linear-gradient(145deg, ${team.colors.primary} 0%, ${team.colors.secondary} 85%)`,
    boxShadow: glow
      ? `0 10px 22px -18px ${team.colors.primary}, inset 0 1px 0 rgba(255,255,255,.18)`
      : 'inset 0 1px 0 rgba(255,255,255,.18)',
  }

  return (
    <span
      style={style}
      className={cn(
        'relative inline-grid shrink-0 place-items-center overflow-hidden border border-white/15 font-display font-extrabold tracking-tight text-white/95',
        sizes[size],
        className,
      )}
      aria-hidden="true"
    >
      <span className="absolute inset-x-1 top-0.5 h-px bg-white/35" />
      <span
        className="absolute inset-0 opacity-40"
        style={{
          background: `radial-gradient(circle at 30% 10%, ${team.colors.accent}55, transparent 55%)`,
        }}
      />
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="relative h-[78%] w-[78%] object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
          onError={() => setSourceIndex((index) => index + 1)}
        />
      ) : (
        <span className="relative">{team.code}</span>
      )}
      <span
        className="absolute bottom-1 right-1 h-1 w-1 rounded-full"
        style={{ background: team.colors.accent }}
      />
    </span>
  )
}
