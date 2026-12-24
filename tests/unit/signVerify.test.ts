import { describe, expect, it } from 'vitest'
import type { Contact, MasternodeDto, WalletAddressDto } from '../../src/renderer/src/api/types'
import { SIGN_VERIFY_COPY } from '../../src/renderer/src/constants/tools'
import {
  buildSignAddressOptions,
  buildVerifyAddressOptions,
  filterSignAddressOptions,
  formatSignMessageError,
} from '../../src/renderer/src/utils/signVerify'

const makeAddr = (address: string, isChange: number, label: string | null = null): WalletAddressDto => ({
  walletId: 'w1',
  accountId: 0,
  address,
  derivationPath: `m/44'/5'/0'/${isChange}/0`,
  index: 0,
  isChange,
  isUsed: false,
  balance: 0n,
  txCount: 0,
  label,
  usdBalance: null,
})

const makeNode = (overrides: Partial<MasternodeDto>): MasternodeDto => ({
  proTxHash: 'a'.repeat(64),
  type: 'Regular',
  status: 'ENABLED',
  posePenaltyScore: 0,
  collateralTxid: 'b'.repeat(64),
  collateralVout: 0,
  collateralAddress: 'Xcol',
  serviceAddress: '1.2.3.4:9999',
  payeeAddress: 'Xpay',
  ownerAddress: 'Xown',
  votingAddress: 'Xvte',
  operatorPublicKey: 'c'.repeat(96),
  ownerKeyIndex: null,
  votingKeyIndex: null,
  operatorKeyIndex: null,
  importedRoles: [],
  importedSigningRoles: [],
  platformNodeId: null,
  platformP2PPort: null,
  platformHttpPort: null,
  lastPaidBlock: null,
  lastPaidTime: null,
  registeredHeight: 1,
  isShared: false,
  shares: null,
  ...overrides,
})

describe('signVerify renderer helpers', () => {
  it('builds deduplicated signable address options from wallet and masternode keys', () => {
    const receiving = [makeAddr('Xrec1', 0, 'Main'), makeAddr('Xdup', 0, 'Dup')]
    const change = [makeAddr('Xchg1', 1)]
    const labels = new Map([['Xchg1', 'Change label'], ['Xown', 'MN Owner Label']])
    const nodes = [
      makeNode({
        ownerAddress: 'Xown',
        ownerKeyIndex: 0,
        votingAddress: 'Xvte',
        importedSigningRoles: ['voting'],
      }),
      makeNode({
        ownerAddress: 'Xunowned',
        votingAddress: 'XunownedVote',
      }),
      makeNode({
        ownerAddress: 'Xdup',
        ownerKeyIndex: 1,
        votingAddress: 'Xvte',
        importedSigningRoles: ['voting'],
      }),
    ]
    const options = buildSignAddressOptions(receiving, change, labels, nodes, new Set(['Xrec1', 'Xdup', 'Xchg1']))
    expect(options.map(o => [o.address, o.role, o.label, o.group])).toEqual([
      ['Xrec1', 'receiving', 'Main', 'wallet'],
      ['Xdup', 'receiving', 'Dup', 'wallet'],
      ['Xchg1', 'change', 'Change label', 'wallet'],
      ['Xown', 'owner', 'MN Owner Label', 'masternode'],
      ['Xvte', 'voting', null, 'masternode'],
    ])
  })

  it('merges address book contacts into verify options without duplicating wallet addresses', () => {
    const signOptions = buildSignAddressOptions([makeAddr('Xrec1', 0, 'Main')], [], new Map(), null, new Set(['Xrec1']))
    const contacts: Contact[] = [
      { id: 1, label: 'Alice', address: 'Xalice', network: 'mainnet', createdAt: 1 },
      { id: 2, label: 'Self', address: 'Xrec1', network: 'mainnet', createdAt: 2 },
    ]
    const options = buildVerifyAddressOptions(signOptions, contacts)
    expect(options.map(o => o.address)).toEqual(['Xrec1', 'Xalice'])
    expect(options[1]).toEqual({ address: 'Xalice', role: 'contact', label: 'Alice', group: 'contact' })
  })

  it('filters address options by address, label, or role', () => {
    const signOptions = buildSignAddressOptions(
      [makeAddr('Xrec1', 0, 'Treasury')],
      [makeAddr('Xchg1', 1, 'Savings')],
      new Map(),
      null,
      new Set(),
    )
    expect(filterSignAddressOptions(signOptions, '').length).toBe(2)
    expect(filterSignAddressOptions(signOptions, 'treas').map(o => o.address)).toEqual(['Xrec1'])
    expect(filterSignAddressOptions(signOptions, 'change').map(o => o.address)).toEqual(['Xchg1'])
    expect(filterSignAddressOptions(signOptions, 'XREC1').map(o => o.address)).toEqual(['Xrec1'])
  })

  it('formats common sign message errors cleanly', () => {
    expect(formatSignMessageError(new Error('Invalid wallet password'))).toBe(SIGN_VERIFY_COPY.invalidPasswordError)
    expect(formatSignMessageError(new Error('The entered address is invalid.'))).toBe(SIGN_VERIFY_COPY.invalidAddressError)
    expect(formatSignMessageError(new Error('Custom error'))).toBe('Custom error')
    expect(formatSignMessageError('')).toBe(SIGN_VERIFY_COPY.signingFailedError)
  })
})
