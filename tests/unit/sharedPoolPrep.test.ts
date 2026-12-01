import { describe, expect, it } from 'vitest'
import type { ListedUtxo, WalletAddressDto } from '@renderer/api/types'
import {
  allSharedFundingCoins,
  cleanUnusedReceivingAddresses,
  eligibleSharedPoolUtxos,
  formatPreparedPoolCopyText,
  resolvePoolAddresses,
} from '@renderer/utils/sharedPoolPrep'

function makeAddress(index: number, overrides: Partial<WalletAddressDto> = {}): WalletAddressDto {
  return {
    walletId: 'w1',
    accountId: 0,
    address: `yAddr${index}`,
    derivationPath: `m/44'/1'/0'/0/${index}`,
    index,
    isChange: 0,
    isUsed: false,
    isLocked: false,
    balance: 0n,
    txCount: 0,
    label: null,
    usdBalance: null,
    ...overrides,
  }
}

function makeUtxo(index: number, satoshis: bigint, overrides: Partial<ListedUtxo> = {}): ListedUtxo {
  return {
    txid: `${index}`.repeat(64).slice(0, 64),
    vout: index,
    satoshis,
    address: `yUtxo${index}`,
    height: 100,
    timestamp: null,
    confirmations: 5,
    isLocked: false,
    collateral: false,
    ...overrides,
  }
}

describe('sharedPoolPrep', () => {
  it('filters clean unused receiving addresses excluding claimed ones', () => {
    const list = [
      makeAddress(0, { isUsed: true }),
      makeAddress(1, { isLocked: true }),
      makeAddress(2),
      makeAddress(3),
    ]
    const clean = cleanUnusedReceivingAddresses(list, new Set(['yAddr2']))
    expect(clean.map(a => a.address)).toEqual(['yAddr3'])
  })

  it('allocates separate vs single addresses, pins saved addresses against claimed shifts, and computes missing count accurately', () => {
    const fourClean = [makeAddress(0), makeAddress(1), makeAddress(2), makeAddress(3)]
    const separateNoFunding = resolvePoolAddresses({ mode: 'separate', receiving: fourClean })
    expect(separateNoFunding.addresses).toEqual({
      funding: null,
      owner: 'yAddr0',
      reward: 'yAddr1',
      refund: 'yAddr2',
    })
    expect(separateNoFunding.missingCount).toBe(0)

    const pinnedAfterClaim = resolvePoolAddresses({
      mode: 'separate',
      receiving: fourClean,
      claimedAddresses: new Set(['yAddr0', 'yAddr1', 'yAddr2']),
      pinnedAddresses: separateNoFunding.addresses,
    })
    expect(pinnedAfterClaim.addresses).toEqual(separateNoFunding.addresses)

    const twoClean = [makeAddress(0), makeAddress(1)]
    const separateShort = resolvePoolAddresses({ mode: 'separate', receiving: twoClean })
    expect(separateShort.addresses).toEqual({
      funding: null,
      owner: 'yAddr0',
      reward: 'yAddr1',
      refund: null,
    })
    expect(separateShort.missingCount).toBe(1)

    const withSelectedFunding = resolvePoolAddresses({
      mode: 'separate',
      receiving: twoClean,
      selectedFundingAddress: 'yFundedUtxoAddr',
    })
    expect(withSelectedFunding.addresses).toEqual({
      funding: 'yFundedUtxoAddr',
      owner: 'yAddr0',
      reward: 'yAddr1',
      refund: null,
    })
    expect(withSelectedFunding.missingCount).toBe(1)

    const single = resolvePoolAddresses({ mode: 'single', receiving: twoClean })
    expect(single.addresses).toEqual({
      funding: null,
      owner: 'yAddr0',
      reward: 'yAddr0',
      refund: 'yAddr0',
    })
    expect(single.missingCount).toBe(0)
  })

  it('filters eligible confirmed unlocked non-collateral UTXOs sorted descending and formats copy summary', () => {
    const utxos = [
      makeUtxo(0, 50_000_000_000n, { isLocked: true }),
      makeUtxo(1, 100_000_000_000n, { collateral: true }),
      makeUtxo(2, 10_000_000_000n, { height: 0 }),
      makeUtxo(3, 25_000_000_000n),
      makeUtxo(4, 75_000_000_000n),
    ]
    const eligible = eligibleSharedPoolUtxos(utxos)
    expect(eligible.map(o => o.utxo.vout)).toEqual([4, 3])

    const summary = formatPreparedPoolCopyText('separate', {
      funding: 'yF',
      owner: 'yO',
      reward: 'yR',
      refund: 'yRef',
    }, eligible[0].utxo)
    expect(summary).toContain('Funding / UTXO address: yF')
    expect(summary).toContain('Share owner address (ownerKeyAddr): yO')
    expect(summary).toContain('750 Dash')

    const noFundingSummary = formatPreparedPoolCopyText('separate', {
      funding: null,
      owner: 'yO',
      reward: 'yR',
      refund: 'yRef',
    }, null)
    expect(noFundingSummary).not.toContain('Funding / UTXO address')
    expect(noFundingSummary).toContain('Share owner address (ownerKeyAddr): yO')
  })

  it('orders allSharedFundingCoins as unlocked confirmed -> unlocked confirming -> locked and excludes collateral', () => {
    const utxos = [
      makeUtxo(0, 50_000_000_000n, { isLocked: true }),
      makeUtxo(1, 100_000_000_000n, { collateral: true }),
      makeUtxo(2, 10_000_000_000n, { height: 0 }),
      makeUtxo(3, 25_000_000_000n),
      makeUtxo(4, 75_000_000_000n),
      makeUtxo(5, 80_000_000_000n, { isLocked: true }),
    ]
    const all = allSharedFundingCoins(utxos)
    expect(all.map(o => o.utxo.vout)).toEqual([4, 3, 2, 5, 0])
    expect(all.every(o => o.outpoint === `${o.utxo.txid}:${o.utxo.vout}`)).toBe(true)
  })
})
