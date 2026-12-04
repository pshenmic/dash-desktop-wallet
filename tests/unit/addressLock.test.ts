import { describe, expect, it } from 'vitest'
import type { WalletAddressDto } from '@renderer/api/types'
import { resolveActiveReceiveCoreAddress } from '@renderer/utils/addressLock'

function coreAddress(address: string, overrides: Partial<WalletAddressDto> = {}): WalletAddressDto {
  return {
    walletId: 'wallet-1',
    accountId: 0,
    address,
    derivationPath: "m/44'/1'/0'/0/0",
    index: 0,
    isChange: 0,
    isUsed: false,
    balance: 0n,
    txCount: 0,
    label: null,
    usdBalance: null,
    ...overrides,
  }
}

describe('addressLock', () => {
  it('skips used, claimed, and derived addresses when choosing an active Receive address', () => {
    const a1 = coreAddress('y1', { isUsed: true, txCount: 1 })
    const a2 = coreAddress('y2')
    const a3 = coreAddress('y3')

    expect(
      resolveActiveReceiveCoreAddress({
        addresses: [a1, a2, a3],
        claimed: new Set(['y2']),
        defaultAddress: 'y1',
        derivedAddress: 'y1',
      }),
    ).toBe('y3')

    expect(
      resolveActiveReceiveCoreAddress({
        addresses: [coreAddress('y1', { isUsed: true, txCount: 1 })],
        claimed: new Set(['yFallback']),
        defaultAddress: 'yFallback',
        derivedAddress: null,
      }),
    ).toBe('yFallback')

    expect(
      resolveActiveReceiveCoreAddress({
        addresses: [coreAddress('y2', { isUsed: true, txCount: 1 })],
        claimed: new Set(),
        defaultAddress: 'yFallback',
        derivedAddress: null,
      }),
    ).toBe('yFallback')
  })
})
