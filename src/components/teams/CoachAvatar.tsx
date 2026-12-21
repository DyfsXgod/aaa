import { useEffect, useState } from 'react'
import { UserRound } from 'lucide-react'
import { cn, getInitials } from '../../lib/utils'

const sizes = {
  sm: 'h-8 w-8 rounded-lg text-[10px]',
  md: 'h-10 w-10 rounded-xl text-xs',
  lg: 'h-12 w-12 rounded-2xl text-sm',
}

const sizePx = { sm: 32, md: 40, lg: 48 } as const

export function CoachAvatar({
  name,
  photoUrl,
  size = 'md',
  className,
}: {
  name: string
  photoUrl?: string | null
  size?: keyof typeof sizes
  className?: string
}) {
  const [imageFailed, setImageFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    setImageFailed(false)
    setLoaded(false)
  }, [photoUrl])

  const showPhoto = Boolean(photoUrl) && !imageFailed
  const initials = getInitials(name)

  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-grid shrink-0 place-items-center overflow-hidden border border-white/10 bg-gradient-to-br from-white/[0.12] to-white/[0.03] font-display font-extrabold text-slate-200',
        sizes[size],
        className,
      )}
    >
      {showPhoto ? (
        <img
          src={photoUrl ?? undefined}
          alt=""
          width={sizePx[size]}
          height={sizePx[size]}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={cn(
            'absolute inset-0 h-full w-full object-cover transition-opacity duration-300',
            loaded ? 'opacity-100' : 'opacity-0',
          )}
          onLoad={() => setLoaded(true)}
          onError={() => setImageFailed(true)}
        />
      ) : initials ? (
        <span className="relative">{initials}</span>
      ) : (
        <UserRound className="relative h-4 w-4" />
      )}
    </span>
  )
}
