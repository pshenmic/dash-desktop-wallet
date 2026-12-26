import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import type { MasternodeDto, ProposalDto } from '@renderer/api/types'
import { CONTACT_IDENTIFIER_CLASS } from '@renderer/constants/addressField'
import {
  ADDRESS_ROW_IDENTIFIER_CLASS,
  ADDRESS_ROW_SECONDARY_IDENTIFIER_CLASS,
} from '@renderer/constants/addressRow'
import { DAO_ROW_IDENTIFIER_CLASS } from '@renderer/constants/dao'
import { NODE_PAYOUT_COPY, NODE_POSE_PENALTY_PILL_CLASS } from '@renderer/constants/masternodeNodes'
import { UNIX_SECOND_MS } from '@renderer/constants/masternodes'
import { DashPayContactRelationship, SearchResultState, UsernamePresentation, UsernameStatus } from '@renderer/enums/DashPay'
import type { ContactRowModel } from '@renderer/types/DashPay'
import type { NameContest } from '@renderer/types/NameContests'
import { nodeLastPayoutLabel, nodePosePenaltyLabel } from '@renderer/utils/masternodeNodes'

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: <T>(initial: T) => [initial, vi.fn()],
}))
vi.mock('@renderer/components/dash-ui-kit-extended', () => ({
  ArrowIcon: 'arrow-icon',
  DeleteIcon: 'delete-icon',
  DocumentIcon: 'document-icon',
  ExternalLinkIcon: 'external-link-icon',
  HighlightedIdentifier: 'highlighted-identifier',
  KeyIcon: 'key-icon',
  SignIcon: 'sign-icon',
  Text: 'ui-text',
  Tooltip: 'tooltip',
}))
vi.mock('@renderer/components/dash-ui-kit-extended/icons', async importOriginal => ({
  ...await importOriginal<typeof import('@renderer/components/dash-ui-kit-extended/icons')>(),
  CopyIcon2: 'copy-icon',
  ExternalLinkIcon: 'external-link-icon',
  TransactionsIcon: 'transactions-icon',
  WebIcon: 'web-icon',
}))
vi.mock('dash-ui-kit/react', () => ({
  TimeDelta: 'time-delta',
}))
vi.mock('@renderer/components/ui/AddressRow', () => ({ default: 'address-row' }))
vi.mock('@renderer/components/ui/AmountSummary', () => ({ default: 'amount-summary' }))
vi.mock('@renderer/components/ui/ContextMenu', () => ({
  default: 'context-menu',
  ContextMenu: 'context-menu',
}))
vi.mock('@renderer/components/ui/CopyButton', () => ({ default: 'copy-button' }))
vi.mock('@renderer/components/ui/CountryFlag', () => ({ default: 'country-flag' }))
vi.mock('@renderer/components/ui/CreditsAmount', () => ({ default: 'credits-amount' }))
vi.mock('@renderer/components/ui/CustomBadge', () => ({ default: 'custom-badge' }))
vi.mock('@renderer/components/ui/DashBigNumber', () => ({ default: 'dash-big-number' }))
vi.mock('@renderer/components/ui/IdentityAvatar', () => ({ default: 'identity-avatar' }))
vi.mock('@renderer/components/ui/SensitiveValue', () => ({ default: 'sensitive-value' }))
vi.mock('@renderer/components/modal/AddressQrModal', () => ({ default: 'address-qr-modal' }))
vi.mock('@renderer/components/pages/identities/IdentityVotingName', () => ({ default: 'identity-voting-name' }))
vi.mock('@renderer/components/pages/masternodes/nodes/MasternodeTypeIcon', () => ({ default: 'masternode-type-icon' }))
vi.mock('@renderer/components/pages/transactions/TransactionCardIcons', () => ({ default: 'tx-card-icons' }))
vi.mock('@renderer/components/pages/dashpay/usernames/UsernameStatusPill', () => ({ default: 'username-status-pill' }))
vi.mock('@renderer/contexts/AuthContext', () => ({
  useAuth: () => ({ status: { network: 'testnet' } }),
}))
vi.mock('@renderer/hooks/useBalanceVisibility', () => ({
  useBalanceVisibility: () => ({ isBalanceVisible: true }),
}))
vi.mock('@renderer/hooks/useFiat', () => ({
  useFiat: () => ({ format: () => '$0', rateReady: false }),
}))

import AddressCard from '@renderer/components/pages/addresses/AddressCard'
import PlatformAddressCard from '@renderer/components/pages/addresses/PlatformAddressCard'
import ContestTableRow from '@renderer/components/pages/dao/contested-resources/ContestTableRow'
import ProposalTableRow from '@renderer/components/pages/dao/proposals/ProposalTableRow'
import SearchResultRow from '@renderer/components/pages/dashpay/addContact/SearchResultRow'
import ContactRow from '@renderer/components/pages/dashpay/contacts/ContactRow'
import UsernameRow from '@renderer/components/pages/dashpay/usernames/UsernameRow'
import IdentityRow from '@renderer/components/pages/identities/IdentityRow'
import NodeCard from '@renderer/components/pages/masternodes/nodes/NodeCard'
import NodeTableRow from '@renderer/components/pages/masternodes/nodes/NodeTableRow'
import TransactionCard from '@renderer/components/pages/transactions/TransactionCard'

function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}

function textContent(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textContent).join('')
  if (isValidElement<Record<string, unknown>>(node)) return textContent(node.props.children as ReactNode)
  return ''
}

function makeNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: 'a'.repeat(64),
    type: 'Evo',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'b'.repeat(64),
    collateralVout: 0,
    collateralAddress: 'yCollateral123',
    serviceAddress: '198.51.100.10:19999',
    countryCode: 'US',
    payeeAddress: 'yPayee123',
    ownerAddress: 'yOwner123',
    votingAddress: 'yVote123',
    operatorPublicKey: 'c'.repeat(96),
    ownerKeyIndex: 0,
    votingKeyIndex: 0,
    operatorKeyIndex: 0,
    importedRoles: [],
    importedSigningRoles: [],
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: 2_050_000,
    lastPaidTime: 1_700_000_000,
    registeredHeight: 2_000_000,
    isShared: false,
    shares: null,
    ...overrides,
  }
}

beforeEach(() => {
  vi.stubGlobal('React', React)
})

afterEach(() => vi.unstubAllGlobals())

describe('masternode payout and PoSe helpers', () => {
  const now = (1_700_000_000 + 4 * 3600) * UNIX_SECOND_MS

  it('formats last payout across time, never paid, block height, and unknown states', () => {
    expect(nodeLastPayoutLabel({ lastPaidTime: 1_700_000_000, lastPaidBlock: 100 }, now)).toBe('Paid 4h ago')
    expect(nodeLastPayoutLabel({ lastPaidTime: null, lastPaidBlock: 0 }, now)).toBe(NODE_PAYOUT_COPY.neverPaid)
    expect(nodeLastPayoutLabel({ lastPaidTime: 0, lastPaidBlock: 0 }, now)).toBe(NODE_PAYOUT_COPY.neverPaid)
    expect(nodeLastPayoutLabel({ lastPaidTime: null, lastPaidBlock: 2_050_000 }, now)).toBe('Paid #2,050,000')
    expect(nodeLastPayoutLabel({ lastPaidTime: null, lastPaidBlock: null }, now)).toBe(NODE_PAYOUT_COPY.noPayoutsYet)
  })

  it('formats PoSe penalty only when score is positive', () => {
    expect(nodePosePenaltyLabel(null)).toBeNull()
    expect(nodePosePenaltyLabel(0)).toBeNull()
    expect(nodePosePenaltyLabel(-5)).toBeNull()
    expect(nodePosePenaltyLabel(120)).toBe('PoSe 120')
  })
})

describe('list row typography (14px primary / 12px secondary)', () => {
  const now = (1_700_000_000 + 4 * 3600) * UNIX_SECOND_MS

  it('NodeTableRow uses 14px service host, 12px ProTxHash, always shows payout, and hides PoSe 0', () => {
    const healthy = NodeTableRow({ node: makeNode({ posePenaltyScore: 0 }), now, onOpen: vi.fn() })
    const healthyNodes = elements(healthy)
    expect(healthyNodes.some(node => node.type === 'masternode-type-icon')).toBe(false)
    expect(healthyNodes.some(node => String(node.props.className).includes('text-sm leading-[1.25] tabular-nums'))).toBe(true)
    const id = healthyNodes.find(node => node.type === 'highlighted-identifier')!
    expect(String(id.props.className)).toContain('text-xs!')
    expect(String(id.props.className)).toContain('leading-4!')
    expect(String(id.props.className)).toContain('[&>div]:leading-4!')
    expect(textContent(healthy)).toContain('Paid 4h ago')
    expect(textContent(healthy)).not.toContain('PoSe')

    const penalized = NodeTableRow({ node: makeNode({ posePenaltyScore: 120, lastPaidTime: null, lastPaidBlock: 0 }), now, onOpen: vi.fn() })
    expect(textContent(penalized)).toContain('PoSe 120')
    expect(textContent(penalized)).toContain(NODE_PAYOUT_COPY.neverPaid)
    expect(elements(penalized).some(node => String(node.props.className).includes(NODE_POSE_PENALTY_PILL_CLASS))).toBe(true)
  })

  it('NodeCard uses 14px host, 12px ProTxHash, payout row, and conditional PoSe pill', () => {
    const healthy = NodeCard({ node: makeNode({ posePenaltyScore: 0 }), now, onOpen: vi.fn() })
    const healthyNodes = elements(healthy)
    expect(healthyNodes.some(node => node.type === 'masternode-type-icon')).toBe(true)
    expect(healthyNodes.some(node => String(node.props.className).includes('text-sm leading-[1.25]'))).toBe(true)
    const id = healthyNodes.find(node => node.type === 'highlighted-identifier')!
    expect(String(id.props.className)).toContain('text-xs!')
    expect(String(id.props.className)).toContain('leading-4!')
    expect(textContent(healthy)).toContain(NODE_PAYOUT_COPY.lastPayoutLabel)
    expect(textContent(healthy)).toContain('Paid 4h ago')
    expect(textContent(healthy)).not.toContain('PoSe')

    const penalized = NodeCard({ node: makeNode({ posePenaltyScore: 80 }), now, onOpen: vi.fn() })
    expect(textContent(penalized)).toContain('PoSe 80')
  })

  it('IdentityRow uses 14px/12px both with and without username', () => {
    const baseIdentity = {
      identityIndex: 0,
      identifier: 'Id111111111111111111111111111111111111111111',
      keys: [],
      balance: { amount: 1_000n, usdAmount: '0' },
      derivationPath: "m/9'/1'/5'/0'",
      assetLockTxid: null,
    }

    const withName = IdentityRow({ identity: { ...baseIdentity, usernames: ['alice.dash'] }, votingNames: [], onOpen: vi.fn() })
    const namedNodes = elements(withName)
    expect(namedNodes.find(node => node.type === 'ui-text' && textContent(node) === 'alice.dash')?.props.size).toBe(14)
    expect(namedNodes.find(node => node.type === 'highlighted-identifier')?.props.className).toBe(ADDRESS_ROW_SECONDARY_IDENTIFIER_CLASS)
    expect(namedNodes.find(node => node.type === 'ui-text' && textContent(node).includes('key'))?.props.size).toBe(12)

    const withoutName = IdentityRow({ identity: { ...baseIdentity, usernames: [] }, votingNames: [], onOpen: vi.fn() })
    const unnamedNodes = elements(withoutName)
    expect(unnamedNodes.find(node => node.type === 'highlighted-identifier')?.props.className).toBe(ADDRESS_ROW_IDENTIFIER_CLASS)
    expect(unnamedNodes.find(node => node.type === 'ui-text' && textContent(node).includes('key'))?.props.size).toBe(12)
  })

  it('AddressCard and PlatformAddressCard render Tx count at 12px', () => {
    const addrTree = AddressCard({
      walletId: 'wallet-1',
      accountId: 0,
      address: 'yTestAddress123',
      derivationPath: "m/44'/1'/0'/0/0",
      index: 0,
      isChange: 0,
      label: null,
      balance: 100_000_000n,
      txCount: 3,
      isUsed: true,
      usdBalance: null,
    })
    const addrRow = elements(addrTree).find(node => node.type === 'address-row')!
    expect(elements(addrRow.props.meta as ReactNode).find(node => node.type === 'ui-text')?.props.size).toBe(12)

    const platTree = PlatformAddressCard({
      platformAddress: 'tdash1test',
      balanceCredits: 10_000n,
      nonce: 2,
    })
    const platRow = elements(platTree).find(node => node.type === 'address-row')!
    expect(elements(platRow.props.meta as ReactNode).find(node => node.type === 'ui-text')?.props.size).toBe(12)
  })

  it('ProposalTableRow and ContestTableRow use 14px primary titles and 12px secondary lines', () => {
    const proposal: ProposalDto = {
      hash: 'd'.repeat(64),
      name: 'dash-core-funding',
      url: 'https://example.com',
      paymentAddress: 'yPay123',
      paymentDuffs: 100_000_000_000n,
      startEpoch: 1_699_000_000,
      endEpoch: 1_701_000_000,
      createdAt: 1_698_000_000,
      collateralHash: 'e'.repeat(64),
    }
    const proposalNodes = elements(ProposalTableRow({ proposal, now, network: 'testnet', onOpen: vi.fn() }))
    expect(proposalNodes.some(node => String(node.props.className).includes('text-sm font-extrabold'))).toBe(true)
    expect(proposalNodes.find(node => node.type === 'highlighted-identifier')?.props.className).toBe(DAO_ROW_IDENTIFIER_CLASS)
    expect(DAO_ROW_IDENTIFIER_CLASS).toContain('text-xs!')

    const contest: NameContest = {
      identifier: 'IdContest',
      label: 'alice',
      normalizedLabel: 'a11ce',
      isContested: true,
      status: UsernameStatus.Voting,
      documentId: null,
      votesLock: 0,
      votesAbstain: 0,
      voteEndsAt: now + 3_600_000,
      voteOutcome: null,
      voteWinner: null,
      contenders: [{ identifier: 'IdContender111', votes: 5 }],
      walletIdentifiers: [],
    }
    const contestNodes = elements(ContestTableRow({ contest, now, network: 'testnet', onOpen: vi.fn() }))
    expect(contestNodes.some(node => String(node.props.className).includes('text-sm font-extrabold'))).toBe(true)
    expect(contestNodes.find(node => node.type === 'highlighted-identifier')?.props.className).toBe(DAO_ROW_IDENTIFIER_CLASS)

    const emptyContest = { ...contest, contenders: [] }
    const emptyContestNodes = elements(ContestTableRow({ contest: emptyContest, now, network: 'testnet', onOpen: vi.fn() }))
    expect(emptyContestNodes.some(node => String(node.props.className).includes('text-xs leading-4 font-medium'))).toBe(true)
  })

  it('TransactionCard uses 14px title and 12px transaction ID even with fullIdentifiers', () => {
    const txId = 'f'.repeat(64)
    const nodes = elements(TransactionCard({
      id: txId,
      status: 'success',
      kind: 'core',
      title: 'Receive',
      subtitleLabel: 'from',
      labelValue: 'yFrom123',
      amount: 100_000_000n,
      date: new Date(now),
      direction: 'in',
      fullIdentifiers: true,
    }))
    const texts = nodes.filter(node => node.type === 'ui-text')
    expect(texts.find(node => textContent(node) === 'Receive')?.props.size).toBe(14)
    const idNode = texts.find(node => textContent(node) === txId)!
    expect(idNode.props.size).toBe(12)
    expect(String(idNode.props.className)).not.toContain('text-[.5625rem]!')
  })

  it('ContactRow, UsernameRow, and SearchResultRow use 14px primary and 12px secondary', () => {
    const baseModel: ContactRowModel = {
      contact: {
        identifier: 'IdMe',
        contactId: 'IdContact123456',
        relationship: DashPayContactRelationship.Established,
        usernames: ['bob.dash'],
        incomingCreatedAt: now - 1000,
        outgoingCreatedAt: now - 1000,
        paymentChannelBroken: false,
      },
      name: 'bob.dash',
      extraNames: 0,
      isWalletIdentity: false,
      payable: true,
      lastActivity: now - 1000,
    }

    const namedContact = elements(ContactRow({ model: baseModel, now, canSend: true, onOpen: vi.fn(), onAccept: vi.fn(), onPay: vi.fn() }))
    expect(namedContact.find(node => node.type === 'ui-text' && textContent(node) === 'bob.dash')?.props.size).toBe(14)
    expect(namedContact.find(node => node.type === 'ui-text' && textContent(node).includes('IdContact123456'))?.props.size).toBe(12)

    const unnamedContact = elements(ContactRow({ model: { ...baseModel, name: null }, now, canSend: true, onOpen: vi.fn(), onAccept: vi.fn(), onPay: vi.fn() }))
    expect(unnamedContact.find(node => node.type === 'highlighted-identifier')?.props.className).toBe(CONTACT_IDENTIFIER_CLASS)
    expect(CONTACT_IDENTIFIER_CLASS).toContain('text-sm')
    expect(CONTACT_IDENTIFIER_CLASS).not.toContain('text-sm!')

    const usernameNodes = elements(UsernameRow({
      row: {
        label: 'alice',
        normalizedLabel: 'a11ce',
        fullName: 'alice.dash',
        presentation: UsernamePresentation.Voting,
        isContested: true,
        isPrimary: true,
        username: null,
      },
      now,
      onOpen: vi.fn(),
      onRegister: vi.fn(),
    }))
    expect(usernameNodes.find(node => node.type === 'ui-text' && textContent(node).startsWith('alice'))?.props.size).toBe(14)
    const usernameCaption = usernameNodes.filter(node => node.type === 'ui-text').at(-1)!
    expect(usernameCaption.props.size).toBe(12)

    const namedResult = elements(SearchResultRow({
      row: { identifier: 'IdSearch123', name: 'carol.dash', extraNames: 0, state: SearchResultState.None },
      checked: false,
      focusable: true,
      acceptDisabled: false,
      onSelect: vi.fn(),
      onOpenContact: vi.fn(),
      onAccept: vi.fn(),
    }))
    expect(namedResult.find(node => node.type === 'ui-text' && textContent(node) === 'carol.dash')?.props.size).toBe(14)
    expect(namedResult.find(node => node.type === 'highlighted-identifier')?.props.className).toBe(ADDRESS_ROW_SECONDARY_IDENTIFIER_CLASS)

    const unnamedResult = elements(SearchResultRow({
      row: { identifier: 'IdSearch456', name: null, extraNames: 0, state: SearchResultState.None },
      checked: false,
      focusable: true,
      acceptDisabled: false,
      onSelect: vi.fn(),
      onOpenContact: vi.fn(),
      onAccept: vi.fn(),
    }))
    expect(unnamedResult.find(node => node.type === 'highlighted-identifier')?.props.className).toBe(CONTACT_IDENTIFIER_CLASS)
    expect(unnamedResult.find(node => node.type === 'ui-text')?.props.size).toBe(12)
  })
})
