import type { UpdateChannel } from '@renderer/api/types'

export const UPDATE_RELEASES_PAGE_URL = 'https://github.com/pshenmic/dash-desktop-wallet/releases'

export const UPDATE_CHANNEL_OPTIONS: ReadonlyArray<{ value: UpdateChannel; labelKey: string }> = [
  { value: 'stable', labelKey: 'settings.channelStable' },
  { value: 'candidate', labelKey: 'settings.channelCandidate' },
]

export const SUPPORT_REPORT_COPIED_MS = 1800
