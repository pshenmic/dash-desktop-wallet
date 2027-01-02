import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import type { PlatformAddressDto, WalletAddressDto } from '../../src/renderer/src/api/types'
import { ADDRESSES_SEARCH_COPY } from '../../src/renderer/src/constants/addressesPage'
import { SEARCH_CLEAR_LABEL } from '../../src/renderer/src/constants/listToolbar'
import { ShieldedSyncPhase } from '../../src/renderer/src/enums/ShieldedSyncPhase'

import type { MasternodeAddressRole } from '../../src/renderer/src/utils/masternodeAddressRoles'

const harness = vi.hoisted(() => ({
  stateIndex: 0,
  states: [] as unknown[],
  searchParams: new URLSearchParams(),
  receiving: [] as WalletAddressDto[],
  change: [] as WalletAddressDto[],
  platformAddresses: [] as PlatformAddressDto[],
  labelsByAddress: new Map<string, string>(),
  mnRolesByAddress: new Map<string, MasternodeAddressRole[]>(),
  shieldedAddresses: null as string[] | null,
  shieldedChecking: false,
}))

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: <T,>(initial: T) => {
    const index = harness.stateIndex++
    if (!(index in harness.states)) harness.states[index] = initial
    return [harness.states[index], (update: T | ((previous: T) => T)) => {
      harness.states[index] = typeof update === 'function' ? (update as (previous: T) => T)(harness.states[index] as T) : update
    }]
  },
  useEffect: () => {},
  useMemo: <T,>(factory: () => T) => factory(),
  useRef: <T,>(initial: T) => ({ current: initial }),
}))

vi.mock('react-router-dom', () => ({
  useSearchParams: () => [harness.searchParams, vi.fn()],
}))

vi.mock('@renderer/contexts/AuthContext', () => ({
  useAuth: () => ({ status: { selectedWalletId: 'wallet-1', network: 'testnet' } }),
}))

vi.mock('@renderer/hooks/useAdresses', () => ({
  useAdresses: () => ({ receiving: harness.receiving, change: harness.change, loading: false, err: null }),
  refreshAddresses: vi.fn(),
}))

vi.mock('@renderer/hooks/usePlatformAddresses', () => ({
  usePlatformAddresses: () => ({ platformAddresses: harness.platformAddresses, loading: false, err: null }),
  refreshPlatformAddresses: vi.fn(),
}))

vi.mock('@renderer/hooks/useReceiveRequests', () => ({
  useReceiveRequests: () => ({ labelsByAddress: harness.labelsByAddress }),
}))

vi.mock('@renderer/hooks/useMasternodeAddressLabels', () => ({
  useMasternodeAddressLabels: () => harness.mnRolesByAddress,
}))

vi.mock('@renderer/hooks/useShieldedAddresses', () => ({
  useShieldedAddresses: () => ({ addresses: harness.shieldedAddresses, loading: harness.shieldedChecking }),
  setShieldedAddresses: vi.fn(),
  startShieldedSyncWithAddressPool: vi.fn(),
  topUpShieldedAddresses: vi.fn(),
}))

vi.mock('@renderer/hooks/useShielded', () => ({
  useShieldedSyncState: () => ({ phase: ShieldedSyncPhase.Idle, notes: [], fetched: 0, total: 0, error: null }),
}))

vi.mock('@renderer/hooks/useBalanceVisibility', () => ({
  useBalanceVisibility: () => ({ isBalanceVisible: true }),
}))

vi.mock('@renderer/api', () => ({
  API: {
    setAddressLabel: vi.fn(),
    verifyWalletPassword: vi.fn(),
    getShieldedAddresses: vi.fn(),
    addShieldedAddress: vi.fn(),
    startShieldedSync: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('@renderer/components/dash-ui-kit-extended', () => ({
  Button: 'button',
  InfoTooltip: 'info-tooltip',
  ShieldSmallIcon: 'shield-icon',
  Text: 'span',
  Tooltip: 'tooltip',
}))

vi.mock('@renderer/components/ui/PageTabs', () => ({
  default: function PageTabsMock({
    items,
    value,
  }: {
    items: Array<{ value: string; label: string; count?: number; content: ReactNode }>
    value: string
  }) {
    const active = items.find(item => item.value === value) ?? items[0]
    return React.createElement('page-tabs', { value, items }, active?.content)
  },
}))

vi.mock('@renderer/components/ui/SearchField', () => ({
  default: 'search-field',
}))

vi.mock('@renderer/components/ui/NoResults', () => ({
  default: 'no-results',
}))

vi.mock('@renderer/components/ui/RetryButton', () => ({
  default: 'retry-button',
}))

vi.mock('@renderer/components/ui/Skeleton', () => ({
  default: 'list-skeleton',
}))

vi.mock('@renderer/components/ui/SyncGateNotice', () => ({
  default: 'sync-gate-notice',
}))

vi.mock('@renderer/components/ui/AddressRow', () => ({
  default: 'address-row',
}))

vi.mock('@renderer/components/ui/CreditsAmount', () => ({
  default: 'credits-amount',
}))

vi.mock('@renderer/components/ui/PasswordField', () => ({
  default: 'password-field',
}))

vi.mock('@renderer/components/modal/ShieldedUnlockModal', () => ({
  default: 'shielded-unlock-modal',
}))

vi.mock('@renderer/components/ui/ShieldedNotesAlert', () => ({
  default: 'shielded-notes-alert',
}))

vi.mock('@renderer/components/pages/addresses/AddressCard', () => ({
  default: 'address-card',
}))

vi.mock('@renderer/components/pages/addresses/PlatformAddressCard', () => ({
  default: 'platform-address-card',
}))

vi.mock('@renderer/components/pages/addresses/PlatformUnlockTab', () => ({
  default: 'platform-unlock-tab',
}))

vi.mock('@renderer/components/pages/addresses/AddAddressSection', () => ({
  default: 'add-address-section',
}))

import AddressList from '../../src/renderer/src/components/pages/addresses/AddressList'
import ShieldedAddressTab from '../../src/renderer/src/components/pages/addresses/ShieldedAddressTab'

function coreAddress(address: string, label: string | null = null, isChange = 0): WalletAddressDto {
  return {
    walletId: 'wallet-1',
    accountId: 0,
    address,
    derivationPath: `m/44'/1'/0'/${isChange}/0`,
    index: 0,
    isChange,
    isUsed: false,
    balance: 0n,
    txCount: 0,
    label,
    usdBalance: null,
  }
}

function platformAddress(address: string): PlatformAddressDto {
  return {
    platformAddress: address,
    balanceCredits: 100n,
    nonce: 1,
  }
}

function collectNodes(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(collectNodes)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  const resolved = typeof node.type === 'function'
    ? (node.type as (props: Record<string, unknown>) => ReactNode)(node.props)
    : node.props.children as ReactNode
  return [node, ...collectNodes(resolved)]
}

function renderAddressList(overrides: Partial<React.ComponentProps<typeof AddressList>> = {}) {
  harness.stateIndex = 0
  return collectNodes(AddressList({ ...overrides }))
}

function renderShieldedTab(query: string, onQueryChange = vi.fn()) {
  harness.stateIndex = 0
  return collectNodes(ShieldedAddressTab({ walletId: 'wallet-1', query, onQueryChange }))
}

beforeEach(() => {
  vi.stubGlobal('React', React)
  harness.states = []
  harness.searchParams = new URLSearchParams()
  harness.receiving = [
    coreAddress('yRecvCold111', 'Cold Storage'),
    coreAddress('yRecvInvoice222', null),
  ]
  harness.change = [
    coreAddress('yChangeVault333', 'Change Vault', 1),
  ]
  harness.platformAddresses = [
    platformAddress('tdash1platalpha'),
    platformAddress('tdash1platbeta'),
  ]
  harness.labelsByAddress = new Map([
    ['yRecvInvoice222', 'Invoice #42'],
    ['tdash1platalpha', 'Platform Savings'],
    ['utest1shieldedalpha', 'Private Vault'],
  ])
  harness.mnRolesByAddress = new Map()
  harness.shieldedAddresses = ['utest1shieldedalpha', 'utest1shieldedbeta']
  harness.shieldedChecking = false
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AddressList search filter', () => {
  it('renders SearchField and filters Receiving addresses by label, Receive label, and address', () => {
    let nodes = renderAddressList()
    const search = nodes.find(node => node.type === 'search-field')!
    expect(search.props.placeholder).toBe(ADDRESSES_SEARCH_COPY.placeholder)
    expect(search.props.ariaLabel).toBe(ADDRESSES_SEARCH_COPY.label)
    expect(nodes.filter(node => node.type === 'address-card')).toHaveLength(2)
    expect(nodes.some(node => node.type === 'add-address-section')).toBe(true)

    ;(search.props.onChange as (value: string) => void)('invoice')
    nodes = renderAddressList()
    const cardsByReceiveLabel = nodes.filter(node => node.type === 'address-card')
    expect(cardsByReceiveLabel.map(node => node.props.address)).toEqual(['yRecvInvoice222'])
    expect(nodes.some(node => node.type === 'add-address-section')).toBe(false)

    ;(nodes.find(node => node.type === 'search-field')!.props.onChange as (value: string) => void)('COLD111')
    nodes = renderAddressList()
    expect(nodes.filter(node => node.type === 'address-card').map(node => node.props.address)).toEqual(['yRecvCold111'])
  })

  it('shows NoResults with Clear search action on empty match and clears the query on click', () => {
    let nodes = renderAddressList()
    const search = nodes.find(node => node.type === 'search-field')!
    ;(search.props.onChange as (value: string) => void)('nonexistent')

    nodes = renderAddressList()
    const noResults = nodes.find(node => node.type === 'no-results')!
    expect(noResults.props.title).toBe(ADDRESSES_SEARCH_COPY.noMatch)
    expect(nodes.some(node => node.type === 'add-address-section')).toBe(false)

    const clearBtn = collectNodes(noResults.props.action as ReactNode).find(node => node.type === 'button')!
    expect(clearBtn.props.children).toBe(SEARCH_CLEAR_LABEL)
    ;(clearBtn.props.onClick as () => void)()

    nodes = renderAddressList()
    expect(nodes.find(node => node.type === 'search-field')!.props.value).toBe('')
    expect(nodes.filter(node => node.type === 'address-card')).toHaveLength(2)
    expect(nodes.some(node => node.type === 'add-address-section')).toBe(true)
  })

  it('filters Change and Platform tabs and hides SearchField when coreGated or Platform is locked', () => {
    harness.searchParams = new URLSearchParams('tab=change')
    let nodes = renderAddressList()
    ;(nodes.find(node => node.type === 'search-field')!.props.onChange as (value: string) => void)('vault')
    nodes = renderAddressList()
    expect(nodes.filter(node => node.type === 'address-card').map(node => node.props.address)).toEqual(['yChangeVault333'])

    harness.states = []
    harness.searchParams = new URLSearchParams('tab=change')
    const gatedNodes = renderAddressList({ coreGated: true })
    expect(gatedNodes.some(node => node.type === 'sync-gate-notice')).toBe(true)
    expect(gatedNodes.some(node => node.type === 'search-field')).toBe(false)

    harness.states = []
    harness.searchParams = new URLSearchParams('tab=platform')
    nodes = renderAddressList()
    ;(nodes.find(node => node.type === 'search-field')!.props.onChange as (value: string) => void)('savings')
    nodes = renderAddressList()
    expect(nodes.filter(node => node.type === 'platform-address-card').map(node => node.props.platformAddress)).toEqual(['tdash1platalpha'])

    harness.states = []
    harness.platformAddresses = []
    harness.searchParams = new URLSearchParams('tab=platform')
    const lockedPlatformNodes = renderAddressList()
    expect(lockedPlatformNodes.some(node => node.type === 'platform-unlock-tab')).toBe(true)
    expect(lockedPlatformNodes.some(node => node.type === 'search-field')).toBe(false)
  })

  it('passes tab counts to PageTabs and omits counts for gated core and shielded tabs', () => {
    const nodes = renderAddressList()
    const tabs = nodes.find(node => node.type === 'page-tabs')!
    const items = tabs.props.items as Array<{ value: string; count?: number }>
    expect(items.find(item => item.value === 'receiving')?.count).toBe(2)
    expect(items.find(item => item.value === 'change')?.count).toBe(1)
    expect(items.find(item => item.value === 'platform')?.count).toBe(2)
    expect(items.find(item => item.value === 'shielded')?.count).toBeUndefined()

    harness.states = []
    const gatedTabs = renderAddressList({ coreGated: true }).find(node => node.type === 'page-tabs')!
    const gatedItems = gatedTabs.props.items as Array<{ value: string; count?: number }>
    expect(gatedItems.find(item => item.value === 'receiving')?.count).toBeUndefined()
    expect(gatedItems.find(item => item.value === 'change')?.count).toBeUndefined()
    expect(gatedItems.find(item => item.value === 'platform')?.count).toBe(2)
  })

  it('displays derived masternode role labels and matches searches for role names', () => {
    harness.receiving = [
      coreAddress('yMnCollateral', 'Evonode collateral'),
      coreAddress('yMnCustom', 'My Node #1'),
      coreAddress('yMnVoting', null),
      coreAddress('yMnOwner', null),
    ]
    harness.change = [
      coreAddress('yMnPayout', null, 1),
    ]
    harness.mnRolesByAddress = new Map([
      ['yMnCollateral', ['collateral', 'payout']],
      ['yMnCustom', ['collateral']],
      ['yMnVoting', ['voting']],
      ['yMnOwner', ['owner']],
      ['yMnPayout', ['payout']],
    ])

    let nodes = renderAddressList()
    const cards = nodes.filter(node => node.type === 'address-card')
    expect(cards.find(node => node.props.address === 'yMnCollateral')?.props.label).toBe('Masternode: Collateral · Payout')
    expect(cards.find(node => node.props.address === 'yMnCustom')?.props.label).toBe('My Node #1')
    expect(cards.find(node => node.props.address === 'yMnVoting')?.props.label).toBe('Masternode voting')
    expect(cards.find(node => node.props.address === 'yMnOwner')?.props.label).toBe('Masternode owner')

    ;(nodes.find(node => node.type === 'search-field')!.props.onChange as (value: string) => void)('voting')
    nodes = renderAddressList()
    expect(nodes.filter(node => node.type === 'address-card').map(node => node.props.address)).toEqual(['yMnVoting'])

    ;(nodes.find(node => node.type === 'search-field')!.props.onChange as (value: string) => void)('owner')
    nodes = renderAddressList()
    expect(nodes.filter(node => node.type === 'address-card').map(node => node.props.address)).toEqual(['yMnOwner'])

    ;(nodes.find(node => node.type === 'search-field')!.props.onChange as (value: string) => void)('collateral')
    nodes = renderAddressList()
    expect(nodes.filter(node => node.type === 'address-card').map(node => node.props.address)).toEqual(['yMnCollateral'])

    harness.states = []
    harness.searchParams = new URLSearchParams('tab=change')
    let changeNodes = renderAddressList()
    ;(changeNodes.find(node => node.type === 'search-field')!.props.onChange as (value: string) => void)('payout')
    changeNodes = renderAddressList()
    expect(changeNodes.filter(node => node.type === 'address-card').map(node => node.props.address)).toEqual(['yMnPayout'])
  })
})

describe('ShieldedAddressTab search filter', () => {
  it('omits SearchField while checking or locked and filters unlocked Shielded addresses by label and address', () => {
    harness.shieldedChecking = true
    harness.shieldedAddresses = null
    const checkingNodes = renderShieldedTab('vault')
    expect(checkingNodes.some(node => node.type === 'list-skeleton')).toBe(true)
    expect(checkingNodes.some(node => node.type === 'search-field')).toBe(false)

    harness.states = []
    harness.shieldedChecking = false
    harness.shieldedAddresses = null
    const lockedNodes = renderShieldedTab('vault')
    expect(lockedNodes.some(node => node.type === 'password-field')).toBe(true)
    expect(lockedNodes.some(node => node.type === 'search-field')).toBe(false)

    harness.states = []
    harness.shieldedAddresses = ['utest1shieldedalpha', 'utest1shieldedbeta']
    const allNodes = renderShieldedTab('')
    expect(allNodes.some(node => node.type === 'search-field')).toBe(true)
    expect(allNodes.filter(node => node.type === 'address-row')).toHaveLength(2)
    expect(allNodes.some(node => node.type === 'button')).toBe(true)

    harness.states = []
    const byLabel = renderShieldedTab('private')
    expect(byLabel.filter(node => node.type === 'address-row').map(node => node.props.address)).toEqual(['utest1shieldedalpha'])
    expect(byLabel.some(node => node.type === 'button')).toBe(false)

    harness.states = []
    const onQueryChange = vi.fn()
    const empty = renderShieldedTab('missing', onQueryChange)
    const noResults = empty.find(node => node.type === 'no-results')!
    expect(noResults.props.title).toBe(ADDRESSES_SEARCH_COPY.noMatch)
    const clearBtn = collectNodes(noResults.props.action as ReactNode).find(node => node.type === 'button')!
    ;(clearBtn.props.onClick as () => void)()
    expect(onQueryChange).toHaveBeenCalledWith('')
  })
})
