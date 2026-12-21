import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { cn } from '../../lib/utils'

const MARK_SRC = '/brand/FOOTLY_mark_dark_background.webp'
const MARK_FALLBACK_SRC = '/brand/FOOTLY_mark_dark_background.png'

// The supplied PNG has an opaque dark background with asymmetric empty margins.
// These bounds isolate the actual artwork (with a small 4px safety padding) so
// layout containers align to the visible mark without editing the source image.
const MARK_IMAGE = { width: 948, height: 696 }
const MARK_BOUNDS = { left: 80, top: 92, width: 773, height: 601 }

export function LogoMark({
  className,
}: {
  className?: string
}) {
  const [fallback, setFallback] = useState(false)
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-block shrink-0 overflow-hidden mix-blend-lighten transition-transform duration-300 group-hover:scale-[1.02]',
        className ?? 'h-8 lg:h-11',
      )}
      style={{ aspectRatio: `${MARK_BOUNDS.width} / ${MARK_BOUNDS.height}` }}
    >
      <img
        src={fallback ? MARK_FALLBACK_SRC : MARK_SRC}
        alt=""
        width={MARK_IMAGE.width}
        height={MARK_IMAGE.height}
        draggable={false}
        decoding="async"
        onError={() => setFallback(true)}
        className="absolute max-w-none object-contain"
        style={{
          width: `${(MARK_IMAGE.width / MARK_BOUNDS.width) * 100}%`,
          height: `${(MARK_IMAGE.height / MARK_BOUNDS.height) * 100}%`,
          left: `${(-MARK_BOUNDS.left / MARK_BOUNDS.width) * 100}%`,
          top: `${(-MARK_BOUNDS.top / MARK_BOUNDS.height) * 100}%`,
        }}
      />
    </span>
  )
}

export function Logo({
  compact = false,
  className,
  imgClassName,
  size = 'md',
}: {
  compact?: boolean
  className?: string
  imgClassName?: string
  size?: 'md' | 'lg'
}) {
  const { t } = useTranslation()
  const isLarge = size === 'lg'

  return (
    <Link
      to="/"
      className={cn(
        'group inline-flex w-fit min-w-0 items-center',
        compact ? 'shrink-0' : isLarge ? 'gap-1.5 lg:gap-2' : 'gap-1.5 lg:gap-[7px]',
        className,
      )}
      aria-label={t('logo.home')}
    >
      <LogoMark
        className={
          imgClassName ??
          (compact ? 'h-10' : isLarge ? 'h-8 lg:h-12' : 'h-8 lg:h-11')
        }
      />
      {!compact && (
        <span className="inline-flex min-w-0 flex-col items-start leading-none">
          <span
            className={cn(
              'whitespace-nowrap font-display font-extrabold italic leading-none tracking-[-0.03em]',
              isLarge
                ? 'text-[19px] sm:text-[20px] lg:text-[28px]'
                : 'text-[19px] sm:text-[20px] lg:text-[26px]',
            )}
          >
            <span className="text-white">FOOT</span>
            <span
              className="inline-block align-baseline text-[#00FF66]"
              style={{ clipPath: 'polygon(0 0, 100% 0, 100% 72%, 80% 100%, 0 100%)' }}
            >
              L
            </span>
            <span className="text-[#00FF66]">Y</span>
          </span>
          <span
            className={cn(
              'mt-[2px] block whitespace-nowrap font-sans font-medium leading-none tracking-[0.01em] text-muted lg:mt-[3px]',
              isLarge ? 'text-[8.5px] lg:text-[11px]' : 'text-[8px] lg:text-[10.5px]',
            )}
          >
            {t('logo.subtitle')}
          </span>
        </span>
      )}
    </Link>
  )
}
