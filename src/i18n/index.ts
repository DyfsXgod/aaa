import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en'
import ru from './locales/ru'
import es from './locales/es'
import pt from './locales/pt'
import fr from './locales/fr'

export const LANGUAGES = [
  { code: 'ru', label: 'Русский' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'pt', label: 'Português' },
  { code: 'fr', label: 'Français' },
] as const

export type LanguageCode = (typeof LANGUAGES)[number]['code']

export const LANGUAGE_CODES = LANGUAGES.map((lang) => lang.code)
export const LANGUAGE_STORAGE_KEY = 'footly.locale'

function isLanguageCode(value: string): value is LanguageCode {
  return (LANGUAGE_CODES as readonly string[]).includes(value)
}

export function detectInitialLanguage(): LanguageCode {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
    if (stored && isLanguageCode(stored)) return stored
  } catch {
    // storage unavailable
  }

  const browser = navigator.language?.slice(0, 2).toLowerCase()
  return isLanguageCode(browser) ? browser : 'en'
}

export function persistLanguage(code: LanguageCode): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code)
  } catch {
    // storage unavailable
  }
}

function syncDocumentLanguage(code: string) {
  document.documentElement.lang = code
  document.title = `FOOTLY — ${i18n.t('logo.slogan')}`
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => { finished: Promise<void> }
}

/**
 * Switch language with an optional View Transition crossfade. Falls back to an
 * immediate switch when the API is unavailable or reduced motion is preferred.
 */
export async function changeLanguageSmooth(
  instance: Pick<typeof i18n, 'changeLanguage'>,
  code: LanguageCode,
): Promise<void> {
  const viewDocument = document as ViewTransitionDocument
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  if (typeof viewDocument.startViewTransition === 'function' && !reduceMotion) {
    let changePromise: Promise<unknown> | null = null
    try {
      const transition = viewDocument.startViewTransition(() => {
        changePromise = instance.changeLanguage(code)
        return changePromise.then(() => undefined)
      })
      await transition.finished.catch(() => undefined)
      if (changePromise) {
        await changePromise
        return
      }
    } catch (error) {
      if (changePromise) throw error
    }
  }
  await instance.changeLanguage(code)
}

i18n.on('languageChanged', syncDocumentLanguage)

void i18n.use(initReactI18next).init({
  resources: {
    ru: { translation: ru },
    en: { translation: en },
    es: { translation: es },
    pt: { translation: pt },
    fr: { translation: fr },
  },
  lng: detectInitialLanguage(),
  fallbackLng: 'en',
  supportedLngs: LANGUAGE_CODES as unknown as string[],
  interpolation: { escapeValue: false },
  returnNull: false,
})

export default i18n
