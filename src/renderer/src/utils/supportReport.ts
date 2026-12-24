import { SUPPORT_REPORT_REDACTED, SUPPORT_REPORT_REDACTION_PATTERNS } from '@renderer/constants/supportReport'

export type SupportReportKind = 'issue' | 'feature'

export interface SupportReportFacts {
  kind: SupportReportKind
  appVersion: string
  electronVersion: string
  chromeVersion: string
  nodeVersion: string
  os: string
  arch: string
  packaged: boolean
  network: string
  connectionType: string
  language: string
  displayUnit: string
  syncPhase: string | null
  tipHeight: number | null
  connectedPeers: number | null
  userAgent: string | null
  protocolVersion: number | null
  lastError: string | null
}

export function redactSupportText(text: string): string {
  return SUPPORT_REPORT_REDACTION_PATTERNS.reduce(
    (out, pattern) => out.replace(pattern, SUPPORT_REPORT_REDACTED),
    text,
  )
}

function roughlyHeight(height: number | null): string {
  if (height === null || !Number.isFinite(height) || height <= 0) return 'unknown'
  const bucket = Math.floor(height / 10_000)
  return bucket > 0 ? `${bucket}0k+` : '<10k'
}

export function buildSupportReport(facts: SupportReportFacts): string {
  const lines = [
    `Type: ${facts.kind === 'issue' ? 'Problem' : 'Feature request'}`,
    `App: Dash Desktop Wallet ${facts.appVersion} (${facts.packaged ? 'packaged' : 'development'})`,
    `Runtime: Electron ${facts.electronVersion}, Chrome ${facts.chromeVersion}, Node ${facts.nodeVersion}`,
    `Platform: ${facts.os} (${facts.arch})`,
    `Network: ${facts.network}`,
    `Connection mode: ${facts.connectionType}`,
    `Language: ${facts.language}`,
    `Display unit: ${facts.displayUnit}`,
    `Protocol version: ${facts.protocolVersion ?? 'unknown'}`,
    `Node user agent: ${facts.userAgent ?? 'unavailable'}`,
    `Sync: ${facts.syncPhase ?? 'unavailable'}, peers ${facts.connectedPeers ?? 'unknown'}, tip ${roughlyHeight(facts.tipHeight)}`,
  ]

  if (facts.lastError) {
    lines.push(`Last error: ${facts.lastError}`)
  }

  lines.push('Logs: Review Settings > Application logs before sharing.')

  return lines.map(redactSupportText).join('\n')
}
