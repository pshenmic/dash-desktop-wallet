export type LocaleCode =
  | 'en'
  | 'es'
  | 'pt-BR'
  | 'de'
  | 'fr'
  | 'it'
  | 'ru'
  | 'tr'
  | 'zh-Hans'
  | 'ja'
  | 'ko'
  | 'ar'

export type TextDirection = 'ltr' | 'rtl'

export interface PluralMessage {
  readonly zero?: string
  readonly one?: string
  readonly two?: string
  readonly few?: string
  readonly many?: string
  readonly other: string
}

export type MessageValue = string | PluralMessage

export interface MessageTree {
  readonly [key: string]: MessageTree | MessageValue
}

export type TranslationValues = Record<string, string | number | boolean | null | undefined>

export interface LocaleDefinition {
  code: LocaleCode
  name: string
  dir: TextDirection
  overrides: Readonly<Record<string, MessageValue>>
}
