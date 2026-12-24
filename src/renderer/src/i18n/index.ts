import type { LocaleDefinition } from '@renderer/types/I18n'
import { flattenCatalog } from '@renderer/utils/i18n'
import { en } from './en'
import { es } from './locales/es'
import { ptBR } from './locales/pt-BR'
import { de } from './locales/de'
import { fr } from './locales/fr'
import { it } from './locales/it'
import { ru } from './locales/ru'
import { tr } from './locales/tr'
import { zhHans } from './locales/zh-Hans'
import { ja } from './locales/ja'
import { ko } from './locales/ko'
import { ar } from './locales/ar'

export const ENGLISH_CATALOG = flattenCatalog(en)

export const SHIPPED_LOCALES: readonly LocaleDefinition[] = [
  { code: 'en', name: 'English', dir: 'ltr', overrides: {} },
  { code: 'es', name: 'Español', dir: 'ltr', overrides: es },
  { code: 'pt-BR', name: 'Português (Brasil)', dir: 'ltr', overrides: ptBR },
  { code: 'de', name: 'Deutsch', dir: 'ltr', overrides: de },
  { code: 'fr', name: 'Français', dir: 'ltr', overrides: fr },
  { code: 'it', name: 'Italiano', dir: 'ltr', overrides: it },
  { code: 'ru', name: 'Русский', dir: 'ltr', overrides: ru },
  { code: 'tr', name: 'Türkçe', dir: 'ltr', overrides: tr },
  { code: 'zh-Hans', name: '简体中文', dir: 'ltr', overrides: zhHans },
  { code: 'ja', name: '日本語', dir: 'ltr', overrides: ja },
  { code: 'ko', name: '한국어', dir: 'ltr', overrides: ko },
  { code: 'ar', name: 'العربية', dir: 'rtl', overrides: ar },
]
