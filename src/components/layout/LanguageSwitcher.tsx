import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, Globe } from 'lucide-react'
import { LANGUAGES, type LanguageCode } from '../../i18n'
import { useLanguageSync } from '../../i18n/useLanguageSync'
import { cn } from '../../lib/utils'

export function LanguageSwitcher() {
  const { i18n } = useTranslation()
  const { changeLanguage } = useLanguageSync()
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const current = LANGUAGES.find((lang) => lang.code === i18n.language) ?? LANGUAGES[1]

  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const selectLanguage = (code: LanguageCode) => {
    setOpen(false)
    void changeLanguage(code)
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="btn btn-secondary group h-10 gap-1.5 px-2.5 text-[11px] uppercase tracking-[0.08em] sm:px-3"
        aria-label={i18n.t('account.language')}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <Globe className="h-4 w-4 text-cyan/80 transition-transform duration-200 group-hover:rotate-12" />
        <span className="hidden sm:inline">{current.code}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 1 } : { opacity: 0, y: -5, scale: 0.975 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
            style={{ transformOrigin: 'top right' }}
            className="dropdown-surface absolute right-0 top-12 z-50 w-48"
            role="listbox"
            aria-label={i18n.t('account.language')}
          >
            {LANGUAGES.map((lang) => {
              const active = lang.code === current.code
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => selectLanguage(lang.code)}
                  className={cn(
                    'group flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[12px] font-medium transition-all duration-150',
                    active
                      ? 'bg-accent/[0.08] text-white'
                      : 'text-slate-300 hover:translate-x-0.5 hover:bg-white/[0.05] hover:text-white',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full transition-colors',
                        active ? 'bg-accent shadow-[0_0_10px_rgba(0,255,102,0.75)]' : 'bg-white/15',
                      )}
                    />
                    {lang.label}
                  </span>
                  {active && <Check className="h-3.5 w-3.5 text-accent" />}
                </button>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
