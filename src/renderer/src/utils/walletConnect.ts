import type { WalletConnectVerifyStatus } from '@renderer/api/types'
import { WALLETCONNECT_CHAINS, WALLETCONNECT_METHODS } from '@renderer/constants/walletConnect'
import type { VerifyBadgeMeta } from '@renderer/types/WalletConnect'

const HEX_64_RE = /^[0-9a-fA-F]{64}$/

export function isPlausiblePairingUri(raw: string): boolean {
  const s = raw.trim()
  if (!s.startsWith('wc:') || s.length > 4096) return false
  const rest = s.slice(3)
  const qIdx = rest.indexOf('?')
  if (qIdx < 0) return false
  const topicVersion = rest.slice(0, qIdx)
  const atIdx = topicVersion.indexOf('@')
  if (atIdx < 0) return false
  const topic = topicVersion.slice(0, atIdx)
  const version = topicVersion.slice(atIdx + 1)
  if (!HEX_64_RE.test(topic) || version !== '2') return false
  const params = new URLSearchParams(rest.slice(qIdx + 1))
  const symKey = params.get('symKey') ?? ''
  return params.get('relay-protocol') === 'irn' && HEX_64_RE.test(symKey)
}

export function chainDisplayName(chain: string): string {
  switch (chain) {
    case WALLETCONNECT_CHAINS.dashevoMainnet: return 'Dash Platform (Mainnet)'
    case WALLETCONNECT_CHAINS.bip122Mainnet: return 'Dash Core (Mainnet)'
    case WALLETCONNECT_CHAINS.dashevoTestnet: return 'Dash Platform (Testnet)'
    case WALLETCONNECT_CHAINS.bip122Testnet: return 'Dash Core (Testnet)'
    default: return chain
  }
}

export function methodDisplayName(method: string): string {
  switch (method) {
    case WALLETCONNECT_METHODS.getIdentities: return 'Get identities'
    case WALLETCONNECT_METHODS.appConnect: return 'App Connect'
    default: return method
  }
}

export function verifyBadgeMeta(status: WalletConnectVerifyStatus): VerifyBadgeMeta {
  switch (status) {
    case 'verified':
      return { label: 'Verified', variant: 'default', status }
    case 'domainMismatch':
      return { label: 'Domain mismatch', variant: 'error', status }
    case 'scam':
      return { label: 'Flagged', variant: 'error', status }
    case 'unverified':
    default:
      return { label: 'Unverified', variant: 'warning', status }
  }
}

export function rejectIsPrimary(status: WalletConnectVerifyStatus): boolean {
  return status === 'scam' || status === 'domainMismatch'
}

export function peerInitial(name: string): string {
  const trimmed = name.trim()
  return trimmed.length > 0 ? trimmed[0].toUpperCase() : '?'
}

export function formatSessionExpiry(unixSeconds: number, locale?: string): string {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) return '—'
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(unixSeconds * 1000))
}
