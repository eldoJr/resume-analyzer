import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

// eslint-disable-next-line react-refresh/only-export-components
export const LANGS = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
] as const
export type Lang = (typeof LANGS)[number]['code']

const en = {
  'nav.overview': 'Overview',
  'nav.analyze': 'New analysis',
  'nav.job': 'Job analyzer',
  'nav.reports': 'Reports',
  'nav.compare': 'Compare',
  'nav.ats': 'ATS check',
  'nav.builder': 'Resume builder',
  'nav.optimize': 'Optimize for a job',
  'nav.cover': 'Cover letter',
  'nav.settings': 'Settings',
  'nav.groupAnalyze': 'Analyze',
  'nav.groupBuild': 'Build',
  'lang.label': 'Language',
  'user.signIn': 'Sign in',
} as const
export type StringKey = keyof typeof en

const es: Record<StringKey, string> = {
  'nav.overview': 'Resumen',
  'nav.analyze': 'Nuevo análisis',
  'nav.job': 'Analizador de ofertas',
  'nav.reports': 'Informes',
  'nav.compare': 'Comparar',
  'nav.ats': 'Revisión ATS',
  'nav.builder': 'Creador de CV',
  'nav.optimize': 'Optimizar para un puesto',
  'nav.cover': 'Carta de presentación',
  'nav.settings': 'Ajustes',
  'nav.groupAnalyze': 'Analizar',
  'nav.groupBuild': 'Crear',
  'lang.label': 'Idioma',
  'user.signIn': 'Iniciar sesión',
}
const fr: Record<StringKey, string> = {
  'nav.overview': 'Vue d’ensemble',
  'nav.analyze': 'Nouvelle analyse',
  'nav.job': 'Analyseur d’offres',
  'nav.reports': 'Rapports',
  'nav.compare': 'Comparer',
  'nav.ats': 'Contrôle ATS',
  'nav.builder': 'Créateur de CV',
  'nav.optimize': 'Optimiser pour un poste',
  'nav.cover': 'Lettre de motivation',
  'nav.settings': 'Paramètres',
  'nav.groupAnalyze': 'Analyser',
  'nav.groupBuild': 'Créer',
  'lang.label': 'Langue',
  'user.signIn': 'Se connecter',
}
const de: Record<StringKey, string> = {
  'nav.overview': 'Übersicht',
  'nav.analyze': 'Neue Analyse',
  'nav.job': 'Stellen-Analyse',
  'nav.reports': 'Berichte',
  'nav.compare': 'Vergleichen',
  'nav.ats': 'ATS-Prüfung',
  'nav.builder': 'Lebenslauf-Editor',
  'nav.optimize': 'Für Stelle optimieren',
  'nav.cover': 'Anschreiben',
  'nav.settings': 'Einstellungen',
  'nav.groupAnalyze': 'Analysieren',
  'nav.groupBuild': 'Erstellen',
  'lang.label': 'Sprache',
  'user.signIn': 'Anmelden',
}
const DICT: Record<Lang, Record<StringKey, string>> = { en, es, fr, de }

interface I18n {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: StringKey) => string
}
const Ctx = createContext<I18n | null>(null)
const STORAGE_KEY = 'resumeiq.lang'

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (LANGS.some((l) => l.code === saved)) return saved as Lang
  } catch {
    /* storage unavailable */
  }
  const browser = navigator.language.slice(0, 2)
  return LANGS.find((l) => l.code === browser)?.code ?? 'en'
}

/** Only the interface language preference is stored in the browser. Resume content never is. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try {
      localStorage.setItem(STORAGE_KEY, l)
    } catch {
      /* ignore */
    }
  }, [])
  const t = useCallback((key: StringKey) => DICT[lang][key] ?? en[key], [lang])
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}
