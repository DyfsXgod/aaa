import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'

function stripe(
  colors: string[],
  direction: 'horizontal' | 'vertical',
): ReactNode {
  const size = direction === 'horizontal' ? 20 / colors.length : 30 / colors.length
  return colors.map((color, index) => (
    <rect
      key={`${color}-${index}`}
      x={direction === 'vertical' ? index * size : 0}
      y={direction === 'horizontal' ? index * size : 0}
      width={direction === 'vertical' ? size : 30}
      height={direction === 'horizontal' ? size : 20}
      fill={color}
    />
  ))
}

function flagMarkup(code: string): ReactNode | null {
  switch (code.toUpperCase()) {
    case 'ENG':
      return (
        <>
          <rect width="30" height="20" fill="#ffffff" />
          <rect x="12" width="6" height="20" fill="#ce1124" />
          <rect y="7" width="30" height="6" fill="#ce1124" />
        </>
      )
    case 'SCO':
      return (
        <>
          <rect width="30" height="20" fill="#005eb8" />
          <path d="M0 0 L30 20 M30 0 L0 20" stroke="#ffffff" strokeWidth="4" />
        </>
      )
    case 'ESP':
      return (
        <>
          <rect width="30" height="20" fill="#aa151b" />
          <rect y="5" width="30" height="10" fill="#f1bf00" />
          <circle cx="8" cy="10" r="2.2" fill="#aa151b" opacity="0.75" />
        </>
      )
    case 'ITA':
      return stripe(['#009246', '#ffffff', '#ce2b37'], 'vertical')
    case 'GER':
      return stripe(['#111111', '#dd0000', '#ffce00'], 'horizontal')
    case 'FRA':
      return stripe(['#0055a4', '#ffffff', '#ef4135'], 'vertical')
    case 'POR':
      return (
        <>
          <rect width="12" height="20" fill="#046a38" />
          <rect x="12" width="18" height="20" fill="#da291c" />
          <circle cx="12" cy="10" r="3.2" fill="#ffd100" />
          <circle cx="12" cy="10" r="1.5" fill="#da291c" />
        </>
      )
    case 'NED':
      return stripe(['#ae1c28', '#ffffff', '#21468b'], 'horizontal')
    case 'BEL':
      return stripe(['#111111', '#fdda24', '#ef3340'], 'vertical')
    case 'SWE':
      return (
        <>
          <rect width="30" height="20" fill="#006aa7" />
          <rect x="9" width="4" height="20" fill="#fecc02" />
          <rect y="8" width="30" height="4" fill="#fecc02" />
        </>
      )
    case 'NOR':
      return (
        <>
          <rect width="30" height="20" fill="#ba0c2f" />
          <rect x="8" width="6" height="20" fill="#ffffff" />
          <rect y="7" width="30" height="6" fill="#ffffff" />
          <rect x="9.5" width="3" height="20" fill="#00205b" />
          <rect y="8.5" width="30" height="3" fill="#00205b" />
        </>
      )
    case 'POL':
      return stripe(['#ffffff', '#dc143c'], 'horizontal')
    case 'SRB':
      return (
        <>
          {stripe(['#c6363c', '#0c4076', '#ffffff'], 'horizontal')}
          <rect x="7" y="8" width="4" height="5" rx="0.8" fill="#c6363c" stroke="#ffffff" strokeWidth="0.6" />
        </>
      )
    case 'CZE':
      return (
        <>
          <rect width="30" height="10" fill="#ffffff" />
          <rect y="10" width="30" height="10" fill="#d7141a" />
          <path d="M0 0 L14 10 L0 20 Z" fill="#11457e" />
        </>
      )
    case 'TUR':
      return (
        <>
          <rect width="30" height="20" fill="#e30a17" />
          <circle cx="11" cy="10" r="5" fill="#ffffff" />
          <circle cx="12.6" cy="10" r="4" fill="#e30a17" />
          <circle cx="18" cy="10" r="1.2" fill="#ffffff" />
        </>
      )
    case 'EGY':
      return (
        <>
          {stripe(['#ce1126', '#ffffff', '#111111'], 'horizontal')}
          <circle cx="15" cy="10" r="1.8" fill="#c09300" />
        </>
      )
    case 'SEN':
      return (
        <>
          {stripe(['#00853f', '#fdef42', '#e31b23'], 'vertical')}
          <circle cx="15" cy="10" r="2.2" fill="#00853f" />
        </>
      )
    case 'GUI':
      return stripe(['#ce1126', '#fcd116', '#009460'], 'vertical')
    case 'NGA':
      return stripe(['#008751', '#ffffff', '#008751'], 'vertical')
    case 'BRA':
      return (
        <>
          <rect width="30" height="20" fill="#009c3b" />
          <path d="M15 3 L27 10 L15 17 L3 10 Z" fill="#ffdf00" />
          <circle cx="15" cy="10" r="3.4" fill="#002776" />
        </>
      )
    case 'ARG':
      return (
        <>
          {stripe(['#75aadb', '#ffffff', '#75aadb'], 'horizontal')}
          <circle cx="15" cy="10" r="1.8" fill="#f6b40e" />
        </>
      )
    case 'USA':
      return (
        <>
          <rect width="30" height="20" fill="#ffffff" />
          {[0, 4, 8, 12, 16].map((y) => (
            <rect key={y} y={y} width="30" height="2" fill="#b22234" />
          ))}
          <rect width="13" height="10" fill="#3c3b6e" />
        </>
      )
    case 'JPN':
      return (
        <>
          <rect width="30" height="20" fill="#ffffff" />
          <circle cx="15" cy="10" r="5.5" fill="#bc002d" />
        </>
      )
    case 'GEO':
      return (
        <>
          <rect width="30" height="20" fill="#ffffff" />
          <rect x="12" width="6" height="20" fill="#ff0000" />
          <rect y="7" width="30" height="6" fill="#ff0000" />
        </>
      )
    case 'KOS':
      return (
        <>
          <rect width="30" height="20" fill="#244aa5" />
          <path d="M11 7 L19 7 L20 12 L15 15 L10 12 Z" fill="#d0a650" />
        </>
      )
    case 'SVN':
      return (
        <>
          {stripe(['#ffffff', '#005da4', '#ed1c24'], 'horizontal')}
          <rect x="6" y="6" width="4" height="5" rx="0.8" fill="#005da4" stroke="#ffffff" strokeWidth="0.6" />
        </>
      )
    case 'ECU':
      return (
        <>
          <rect width="30" height="10" fill="#ffdd00" />
          <rect y="10" width="30" height="5" fill="#034ea2" />
          <rect y="15" width="30" height="5" fill="#ed1c24" />
          <circle cx="15" cy="10" r="2.4" fill="#a8a99e" />
        </>
      )
    default:
      return null
  }
}

/**
 * Small decorative flag used beside localized country names. Uses inline SVG
 * patterns for supported football nations and falls back to a neutral code
 * badge, so it never depends on network assets or OS emoji fonts.
 */
export function CountryFlag({
  code,
  className,
  title,
}: {
  code: string
  className?: string
  title?: string
}) {
  const normalized = code.trim().toUpperCase()
  const markup = flagMarkup(normalized)

  if (!markup) {
    return (
      <span
        aria-hidden="true"
        title={title}
        className={cn(
          'inline-grid h-3.5 w-5 shrink-0 place-items-center rounded-[2px] bg-white/10 text-[6px] font-bold leading-none text-slate-200 ring-1 ring-white/15',
          className,
        )}
      >
        {normalized.slice(0, 3)}
      </span>
    )
  }

  return (
    <svg
      viewBox="0 0 30 20"
      aria-hidden="true"
      focusable="false"
      className={cn('h-3.5 w-5 shrink-0 overflow-hidden rounded-[2px] ring-1 ring-white/15', className)}
    >
      {title ? <title>{title}</title> : null}
      {markup}
    </svg>
  )
}
