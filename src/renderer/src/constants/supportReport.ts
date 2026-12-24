export const SUPPORT_REPORT_REDACTED = '[redacted]'

export const SUPPORT_REPORT_REDACTION_PATTERNS: readonly RegExp[] = [
  // Extended keys (xpub, tprv, ...) and WIF private keys.
  /\b[xtyzuv](?:pub|prv)[1-9A-HJ-NP-Za-km-z]{50,}\b/g,
  /\b[5KLc9][1-9A-HJ-NP-Za-km-z]{50,51}\b/g,
  // Hex of 32 characters and more: txids, hashes, keys, identity ids in hex.
  /\b[0-9a-fA-F]{32,}\b/g,
  // Bech32(m) Dash addresses (Platform, Shielded) and any long bech32 string.
  /\b(?:t?dash|[a-z]{1,10})1[02-9ac-hj-np-z]{20,}\b/gi,
  // Base58 of address length and longer: Core addresses, identity ids, keys.
  /\b[1-9A-HJ-NP-Za-km-z]{25,}\b/g,
  // Links that may carry an address or an amount.
  /\b(?:dash|pay|dashpay|https?):[^\s]*/gi,
  // E-mail addresses and DashPay usernames.
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  /(?<![\w.])@[\w.-]{3,}/g,
  // IPv4 and IPv6 addresses (a peer, a proxy).
  /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g,
  /\b(?:[0-9a-fA-F]{1,4}:){2,7}[0-9a-fA-F]{1,4}\b/g,
  // OS paths that may contain the user's account name.
  /(?:~|\/(?:home|Users|var|data|storage|private))\/[^\s"']*/g,
  /\b[A-Za-z]:\\[^\s"']*/g,
  // Amounts with a unit.
  /\b\d[\d,.\u2009]*\s*(?:DASH|mDASH|\u00b5DASH|\u03bcDASH|uDASH|duffs|tDASH|mtDASH|\u00b5tDASH|\u03bctDASH|tduffs)\b/gi,
]

export const SUPPORT_REPORT_FILENAME_PREFIX = 'dash-desktop-wallet-support-report'
