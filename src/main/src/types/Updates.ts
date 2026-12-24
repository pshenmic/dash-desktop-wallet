import type { DISPLAY_UNITS, SUPPORTED_LANGUAGES, UPDATE_CHANNELS } from '../constants/app'
import type { Network } from './Network'

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]
export type DisplayUnit = (typeof DISPLAY_UNITS)[number]
export type UpdateChannel = (typeof UPDATE_CHANNELS)[number]

export interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prerelease: string | null
  build: string | null
}

export interface GithubReleaseAsset {
  tag_name?: string
  name?: string
  html_url?: string
  draft?: boolean
  prerelease?: boolean
  published_at?: string | null
  body?: string | null
}

export interface UpdateReleaseInfo {
  version: string
  tagName: string
  name: string | null
  htmlUrl: string
  publishedAt: string | null
  prerelease: boolean
  notes: string | null
}

export interface UpdateSettings {
  enabled: boolean
  channel: UpdateChannel
}

export interface UpdateSettingsPatch {
  enabled?: boolean
  channel?: UpdateChannel
}

export type UpdateCheckStatus =
  | 'idle'
  | 'upToDate'
  | 'updateAvailable'
  | 'rateLimited'
  | 'error'

export interface UpdateCheckResult {
  status: UpdateCheckStatus
  currentVersion: string
  channel: UpdateChannel
  checkedAt: number
  latest: UpdateReleaseInfo | null
  error: string | null
}

export interface ProtocolCompatibility {
  supportedVersion: number
  networkVersion: number | null
  network: Network | null
  advisory: boolean
  releasesUrl: string
  checkedAt: number
}
