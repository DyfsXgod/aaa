import { useEffect, useRef, useState, type CSSProperties } from 'react'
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

const sizePx = { xs: 24, sm: 32, md: 40, lg: 56, xl: 80 } as const

interface TeamCrestProps {
  team: Team
  size?: keyof typeof sizes
  className?: string
  glow?: boolean
}

export function TeamCrest({ team, size = 'md', className, glow = false }: TeamCrestProps) {
  const sources = getTeamLogoSources(team.id, team.logoUrl)
  const [sourceIndex, setSourceIndex] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)
  const src = sources[sourceIndex]

  useEffect(() => {
    setSourceIndex(0)
    setLoaded(false)
  }, [team.id, team.logoUrl])

  useEffect(() => {
    const image = imgRef.current
    if (image?.complete && image.naturalWidth > 0) setLoaded(true)
  }, [src])

  const style: CSSProperties = {
    background: `linear-gradient(145deg, ${team.colors.primary} 0%, ${team.colors.secondary} 85%)`,
    boxShadow: glow ? `0 10px 22px -18px ${team.colors.primary}` : undefined,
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
      <span
        className="absolute inset-0 opacity-40"
        style={{
          background: `radial-gradient(circle at 30% 10%, ${team.colors.accent}55, transparent 55%)`,
        }}
      />
      {src ? (
        <img
          ref={imgRef}
          src={src}
          alt=""
          width={sizePx[size]}
          height={sizePx[size]}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={cn(
            'relative h-[78%] w-[78%] object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-[opacity,transform] duration-500 ease-out',
            loaded ? 'scale-100 opacity-100' : 'scale-90 opacity-0',
          )}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(false)
            setSourceIndex((index) => index + 1)
          }}
        />
      ) : (
        <span className="relative">{team.code}</span>
      )}
    </span>
  )
}
