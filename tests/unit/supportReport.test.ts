import { describe, expect, it } from 'vitest'
import { buildSupportReport, redactSupportText } from '../../src/renderer/src/utils/supportReport'

describe('supportReport', () => {
  it('redacts xpubs, WIFs, hashes, addresses, URIs, emails, usernames, IPs, paths, and amounts', () => {
    const xpub = 'xpub6CUGRUonZSQ4TWtTMmzXdrXDtypWKiKrhko4egpiMZbpiaQL2jkwSB1icqYh2cfDfVxdx4df189oLKnC5fSwqPfgyP3hooxujYzAu3fDVmz'
    const wif = '5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ'
    const txid = 'a'.repeat(64)
    const coreAddr = 'XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg'
    const bech32Addr = 'tdash1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6e7abc'
    const uri = 'dash:XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg?amount=1.5'
    const url = 'https://example.com/private?token=secret'
    const email = 'alice@example.com'
    const username = '@alice_dash'
    const ipv4 = '192.168.1.42:9999'
    const ipv6 = '2001:0db8:85a3:0000:0000:8a2e:0370:7334'
    const unixPath = '/Users/alice/.dash-desktop-wallet/storage.db'
    const winPath = 'C:\\Users\\alice\\AppData\\Roaming\\dash-desktop-wallet\\logs\\main.log'

    const samples = [
      xpub,
      wif,
      txid,
      coreAddr,
      bech32Addr,
      uri,
      url,
      email,
      username,
      ipv4,
      ipv6,
      unixPath,
      winPath,
      '12.50000000 DASH',
      '250 mDASH',
      '42 \u03bcDASH',
      '1000 duffs',
      '3.5 tDASH',
    ]

    for (const sample of samples) {
      const result = redactSupportText(`leak=${sample}`)
      expect(result, `Failed to redact: ${sample}`).not.toContain(sample)
      expect(result, `Expected [redacted] for: ${sample}`).toContain('[redacted]')
    }
  })

  it('builds a clean English redacted support report with coarsened block height', () => {
    const report = buildSupportReport({
      kind: 'issue',
      appVersion: '1.1.0-rc.2',
      electronVersion: '35.0.0',
      chromeVersion: '134.0.0',
      nodeVersion: '22.14.0',
      os: 'win32',
      arch: 'x64',
      packaged: false,
      network: 'testnet',
      connectionType: 'p2p',
      language: 'ar',
      displayUnit: 'mDASH',
      syncPhase: 'synced',
      tipHeight: 1_234_567,
      connectedPeers: 8,
      userAgent: '/dash-desktop-wallet:1.1.0-rc.2/ peer 198.51.100.12:19999',
      protocolVersion: 70233,
      lastError: 'Failed reading C:\\Users\\bob\\wallet.dat for 1.5 DASH',
    })

    expect(report).toContain('Type: Problem')
    expect(report).toContain('Network: testnet')
    expect(report).toContain('Language: ar')
    expect(report).toContain('Display unit: mDASH')
    expect(report).toContain('tip 1230k+')
    expect(report).not.toContain('198.51.100.12')
    expect(report).not.toContain('C:\\Users\\bob')
    expect(report).not.toContain('1.5 DASH')
  })
})
