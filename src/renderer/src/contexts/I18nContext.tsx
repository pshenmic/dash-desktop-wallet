import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { API } from '@renderer/api'
import { ENGLISH_CATALOG, SHIPPED_LOCALES } from '@renderer/i18n'
import type { LocaleCode, LocaleDefinition, TextDirection, TranslationValues } from '@renderer/types/I18n'
import { buildCatalog, isRtlLocale, resolveLocaleCode, translateFromCatalog } from '@renderer/utils/i18n'

interface I18nContextValue {
  locale: LocaleCode
  dir: TextDirection
  isRtl: boolean
  locales: readonly LocaleDefinition[]
  t: (key: string, values?: TranslationValues) => string
  setLocale: (code: LocaleCode) => Promise<void>
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'en',
  dir: 'ltr',
  isRtl: false,
  locales: SHIPPED_LOCALES,
  t: (key, values) => translateFromCatalog(ENGLISH_CATALOG, ENGLISH_CATALOG, key, 'en', false, values),
  setLocale: async () => {},
})

export function I18nProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [locale, setLocaleState] = useState<LocaleCode>('en')

  useEffect(() => {
    let cancelled = false
    API.getPreferences()
      .then((prefs) => {
        if (!cancelled) {
          setLocaleState(resolveLocaleCode(prefs.general.language, SHIPPED_LOCALES))
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  const isRtl = isRtlLocale(locale, SHIPPED_LOCALES)
  const dir: TextDirection = isRtl ? 'rtl' : 'ltr'

  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dir = dir
  }, [locale, dir])

  const catalog = useMemo(() => {
    const def = SHIPPED_LOCALES.find((item) => item.code === locale)
    return def ? buildCatalog(ENGLISH_CATALOG, def.overrides) : ENGLISH_CATALOG
  }, [locale])

  const t = useCallback(
    (key: string, values?: TranslationValues) => translateFromCatalog(catalog, ENGLISH_CATALOG, key, locale, isRtl, values),
    [catalog, locale, isRtl],
  )

  const setLocale = useCallback(async (next: LocaleCode): Promise<void> => {
    const resolved = resolveLocaleCode(next, SHIPPED_LOCALES)
    setLocaleState(resolved)
    await API.setLanguage(resolved)
  }, [])

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir,
      isRtl,
      locales: SHIPPED_LOCALES,
      t,
      setLocale,
    }),
    [locale, dir, isRtl, t, setLocale],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext)
}
