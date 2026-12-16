import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, Globe } from 'lucide-react'
import { LANGUAGES, type LanguageCode } from '../../i18n'
import { useLanguageSync } from '../../i18n/useLanguageSync'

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
        className="flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-300 transition hover:border-white/15 hover:text-white sm:px-3"
        aria-label={i18n.t('account.language')}
        aria-expanded={open}
      >
        <Globe className="h-4 w-4 text-muted" />
        <span>{current.code}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 1 } : { opacity: 0, y: -4, scale: 0.985 }}
            transition={{ duration: reduce ? 0 : 0.14 }}
            className="absolute right-0 top-11 z-50 w-44 overflow-hidden rounded-xl border border-white/[0.09] bg-panel p-1.5 shadow-[0_24px_70px_-20px_rgba(0,0,0,.9)]"
          >
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => selectLanguage(lang.code)}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-[12px] font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
              >
                <span>{lang.label}</span>
                {lang.code === current.code && <Check className="h-3.5 w-3.5 text-accent" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
