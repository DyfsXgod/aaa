import { useEffect, useRef, useState } from 'react'
import type { Player, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn } from '../../lib/utils'

const sizes = {
  sm: 'h-8 w-8 rounded-lg text-[10px]',
  md: 'h-10 w-10 rounded-xl text-xs',
  lg: 'h-14 w-14 rounded-2xl text-base',
  xl: 'h-20 w-20 rounded-[26px] text-2xl',
}

const sizePx = { sm: 32, md: 40, lg: 56, xl: 80 } as const

export function PlayerAvatar({
  player,
  size = 'md',
  className,
  team: teamProp,
}: {
  player: Player
  size?: keyof typeof sizes
  className?: string
  team?: Team
}) {
  const { getTeam } = useFootballData()
  const team = teamProp ?? getTeam(player.teamId)
  const [imageFailed, setImageFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)
  const showPhoto = Boolean(player.photoUrl) && !imageFailed
  const initials = player.name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')

  useEffect(() => {
    setImageFailed(false)
    setLoaded(false)
  }, [player.id, player.photoUrl])

  useEffect(() => {
    const image = imgRef.current
    if (image?.complete && image.naturalWidth > 0) setLoaded(true)
  }, [player.photoUrl, imageFailed])

  return (
    <span
      className={cn(
        'relative inline-grid shrink-0 place-items-center overflow-hidden border border-white/15 font-display font-extrabold text-white/95 shadow-soft',
        sizes[size],
        className,
      )}
      style={{ background: `linear-gradient(145deg, ${team.colors.primary}, ${team.colors.secondary})` }}
      aria-hidden="true"
    >
      <span
        className="absolute inset-0 opacity-50"
        style={{ background: `radial-gradient(circle at 30% 10%, ${team.colors.accent}66, transparent 60%)` }}
      />
      {showPhoto ? (
        <img
          ref={imgRef}
          src={player.photoUrl ?? undefined}
          alt=""
          width={sizePx[size]}
          height={sizePx[size]}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={cn(
            'absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out',
            loaded ? 'scale-100 opacity-100' : 'scale-[1.04] opacity-0',
          )}
          onLoad={() => setLoaded(true)}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span className="relative">{initials}</span>
      )}
      <span className="absolute inset-x-1 top-0.5 h-px bg-white/30" />
    </span>
  )
}
