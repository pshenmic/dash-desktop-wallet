import { describe, expect, it } from 'vitest'
import { ENGLISH_CATALOG, SHIPPED_LOCALES } from '../../src/renderer/src/i18n'
import {
  buildCatalog,
  fillTemplate,
  isRtlLocale,
  resolveLocaleCode,
  translateFromCatalog,
} from '../../src/renderer/src/utils/i18n'

describe('i18n', () => {
  it('ships all 12 required locales with Arabic marked RTL', () => {
    const codes = SHIPPED_LOCALES.map((loc) => loc.code)
    expect(codes).toEqual([
      'en',
      'es',
      'pt-BR',
      'de',
      'fr',
      'it',
      'ru',
      'tr',
      'zh-Hans',
      'ja',
      'ko',
      'ar',
    ])
    expect(isRtlLocale('ar', SHIPPED_LOCALES)).toBe(true)
    for (const loc of SHIPPED_LOCALES) {
      if (loc.code !== 'ar') expect(isRtlLocale(loc.code, SHIPPED_LOCALES)).toBe(false)
    }
  })

  it('covers every English key in every non-English locale', () => {
    const englishKeys = [...ENGLISH_CATALOG.keys()].sort()
    for (const loc of SHIPPED_LOCALES) {
      if (loc.code === 'en') continue
      const missing = englishKeys.filter((key) => !(key in loc.overrides))
      const extra = Object.keys(loc.overrides).filter((key) => !ENGLISH_CATALOG.has(key))
      expect(missing, `Missing keys in ${loc.code}`).toEqual([])
      expect(extra, `Unexpected extra keys in ${loc.code}`).toEqual([])
    }
  })

  it('falls back to English for missing keys and interpolates placeholders', () => {
    const partial = buildCatalog(ENGLISH_CATALOG, { 'common.save': 'Guardar' })
    expect(translateFromCatalog(partial, ENGLISH_CATALOG, 'common.save', 'es', false)).toBe('Guardar')
    expect(translateFromCatalog(partial, ENGLISH_CATALOG, 'common.cancel', 'es', false)).toBe('Cancel')
    expect(
      translateFromCatalog(partial, ENGLISH_CATALOG, 'advisory.updateTitle', 'es', false, { version: '2.0.0' }),
    ).toBe('Update available: v2.0.0')
    expect(translateFromCatalog(partial, ENGLISH_CATALOG, 'does.not.exist', 'es', false)).toBe('does.not.exist')
  })

  it('isolates interpolated values in RTL mode', () => {
    const rendered = fillTemplate('الإصدار {version}', { version: '1.2.3' }, 'ar', true)
    expect(rendered).toBe('الإصدار \u20681.2.3\u2069')
  })

  it('resolves exact, case-insensitive, prefix, and fallback locale codes', () => {
    expect(resolveLocaleCode('pt-BR', SHIPPED_LOCALES)).toBe('pt-BR')
    expect(resolveLocaleCode('pt-br', SHIPPED_LOCALES)).toBe('pt-BR')
    expect(resolveLocaleCode('zh-Hans-CN', SHIPPED_LOCALES)).toBe('zh-Hans')
    expect(resolveLocaleCode('fr-CA', SHIPPED_LOCALES)).toBe('fr')
    expect(resolveLocaleCode('xx-YY', SHIPPED_LOCALES)).toBe('en')
    expect(resolveLocaleCode(null, SHIPPED_LOCALES)).toBe('en')
  })
})
