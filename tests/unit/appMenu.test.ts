import { describe, it, expect } from 'vitest'
import type { NavGroup } from '../../src/renderer/src/constants/navigation'
import { NAV_ITEM_COMMANDS } from '../../src/renderer/src/constants/appMenu'
import {
  deriveHiddenMenuCommands,
  formatDiagnosticsText,
  isNavItemVisible,
  parseMnemonicLabel,
} from '../../src/renderer/src/utils/appMenu'

describe('parseMnemonicLabel', () => {
  it('parses leading mnemonic', () => {
    expect(parseMnemonicLabel('&File')).toEqual({
      before: '',
      key: 'F',
      after: 'ile',
      mnemonic: 'f',
    })
  })

  it('parses mid-word mnemonic', () => {
    expect(parseMnemonicLabel('E&dit')).toEqual({
      before: 'E',
      key: 'd',
      after: 'it',
      mnemonic: 'd',
    })
  })

  it('handles escaped double ampersands', () => {
    expect(parseMnemonicLabel('Tools && &Help')).toEqual({
      before: 'Tools & ',
      key: 'H',
      after: 'elp',
      mnemonic: 'h',
    })
  })

  it('returns null mnemonic when no single ampersand is present', () => {
    expect(parseMnemonicLabel('Help')).toEqual({
      before: 'Help',
      key: '',
      after: '',
      mnemonic: null,
    })
  })
})

describe('isNavItemVisible & deriveHiddenMenuCommands', () => {
  const sampleGroups: NavGroup[] = [
    {
      id: 'main',
      items: [
        { id: 'dashboard', label: 'Dashboard', to: '/' },
        { id: 'identities', label: 'Identities', to: '/identities', debugOnly: true },
        { id: 'shielded', label: 'Shielded', to: '/shielded', debugOnly: true },
      ],
    },
  ]

  it('filters debugOnly items based on debugMode', () => {
    expect(isNavItemVisible({ debugOnly: false }, false)).toBe(true)
    expect(isNavItemVisible({ debugOnly: true }, false)).toBe(false)
    expect(isNavItemVisible({ debugOnly: true }, true)).toBe(true)
  })

  it('derives hidden commands from hidden nav items that map to a command', () => {
    expect(deriveHiddenMenuCommands(sampleGroups, NAV_ITEM_COMMANDS, false)).toEqual(['go-identities'])
    expect(deriveHiddenMenuCommands(sampleGroups, NAV_ITEM_COMMANDS, true)).toEqual([])
  })
})

describe('formatDiagnosticsText', () => {
  it('formats app info and network cleanly', () => {
    const text = formatDiagnosticsText(
      {
        name: 'Dash Desktop Wallet',
        version: '1.0.2',
        electron: '44.4.5',
        chrome: '144.0.0.0',
        node: '22.14.0',
        os: 'win32',
        arch: 'x64',
        packaged: false,
      },
      'testnet',
    )
    expect(text).toContain('Dash Desktop Wallet 1.0.2')
    expect(text).toContain('Network: testnet')
    expect(text).toContain('Electron: 44.4.5')
    expect(text).toContain('OS: win32 (x64)')
    expect(text).toContain('Build: Development')
  })

  it('handles missing info and network gracefully', () => {
    const text = formatDiagnosticsText(null, null)
    expect(text).toContain('Dash Desktop Wallet Unavailable')
    expect(text).toContain('Network: Unavailable')
  })
})
