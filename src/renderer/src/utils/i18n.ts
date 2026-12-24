import type { LocaleCode, LocaleDefinition, MessageTree, MessageValue, PluralMessage, TranslationValues } from '@renderer/types/I18n'

const RTL_SCRIPT_RE = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFE\u200F\u202A-\u202E\u2066-\u2069]/
const PLACEHOLDER_RE = /\{(\w+)\}/g
const PARAGRAPH_RE = /(\r\n|[\n\r\x1C-\x1E\x85\u2029])/

const pluralRulesCache = new Map<string, Intl.PluralRules>()
const numberFormatCache = new Map<string, Intl.NumberFormat>()

function isPluralMessage(value: MessageTree | MessageValue): value is PluralMessage {
  return typeof value === 'object' && value !== null && typeof (value as { other?: unknown }).other === 'string'
}

export function flattenCatalog(
  tree: MessageTree,
  prefix = '',
  into = new Map<string, MessageValue>(),
): Map<string, MessageValue> {
  for (const [key, value] of Object.entries(tree)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string' || isPluralMessage(value)) {
      into.set(fullKey, value)
    } else {
      flattenCatalog(value, fullKey, into)
    }
  }
  return into
}

export function buildCatalog(
  english: ReadonlyMap<string, MessageValue>,
  overrides: Readonly<Record<string, MessageValue>>,
): Map<string, MessageValue> {
  const merged = new Map(english)
  for (const [key, value] of Object.entries(overrides)) {
    if (english.has(key)) merged.set(key, value)
  }
  return merged
}

function getPluralRules(locale: string): Intl.PluralRules {
  let cached = pluralRulesCache.get(locale)
  if (!cached) {
    cached = new Intl.PluralRules(locale)
    pluralRulesCache.set(locale, cached)
  }
  return cached
}

function getNumberFormat(locale: string): Intl.NumberFormat {
  let cached = numberFormatCache.get(locale)
  if (!cached) {
    cached = new Intl.NumberFormat(locale)
    numberFormatCache.set(locale, cached)
  }
  return cached
}

function balanceIsolates(text: string): string {
  let open = 0
  let unopened = 0
  for (const ch of text) {
    if (ch >= '\u2066' && ch <= '\u2068') open += 1
    else if (ch === '\u2069') {
      if (open > 0) open -= 1
      else unopened += 1
    }
  }
  return '\u2068'.repeat(unopened) + text + '\u2069'.repeat(open)
}

function isolateBidi(text: string): string {
  return text
    .split(PARAGRAPH_RE)
    .map((part, index) => (index % 2 === 1 ? part : `\u2068${balanceIsolates(part)}\u2069`))
    .join('')
}

export function fillTemplate(
  template: string,
  values: TranslationValues | undefined,
  locale: string,
  isolate: boolean,
): string {
  if (!values) return template
  return template.replace(PLACEHOLDER_RE, (_match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(values, name)) return `{${name}}`
    const raw = values[name]
    if (raw === null || raw === undefined) return ''
    const text = typeof raw === 'number' ? getNumberFormat(locale).format(raw) : String(raw)
    return isolate || RTL_SCRIPT_RE.test(text) ? isolateBidi(text) : text
  })
}

export function resolvePlural(message: MessageValue, count: unknown, locale: string): string {
  if (typeof message === 'string') return message
  if (typeof count !== 'number' || !Number.isFinite(count)) return message.other
  const category = getPluralRules(locale).select(count)
  return message[category] ?? message.other
}

export function translateFromCatalog(
  catalog: ReadonlyMap<string, MessageValue>,
  fallback: ReadonlyMap<string, MessageValue>,
  key: string,
  locale: string,
  isolate: boolean,
  values?: TranslationValues,
): string {
  const entry = catalog.get(key) ?? fallback.get(key)
  if (!entry) return key
  const template = resolvePlural(entry, values?.count, locale)
  return fillTemplate(template, values, locale, isolate)
}

export function resolveLocaleCode(raw: string | null | undefined, locales: readonly LocaleDefinition[]): LocaleCode {
  if (!raw) return 'en'
  const exact = locales.find((loc) => loc.code === raw)
  if (exact) return exact.code
  const lower = raw.toLowerCase()
  const caseMatch = locales.find((loc) => loc.code.toLowerCase() === lower)
  if (caseMatch) return caseMatch.code
  const prefix = lower.split('-')[0]
  const prefixMatch = locales.find((loc) => loc.code.toLowerCase().split('-')[0] === prefix)
  return prefixMatch?.code ?? 'en'
}

export function isRtlLocale(code: LocaleCode, locales: readonly LocaleDefinition[]): boolean {
  return locales.find((loc) => loc.code === code)?.dir === 'rtl'
}
