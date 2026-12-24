import React, { isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PrivateKey } from 'dash-core-sdk'
import type { MasternodeDto } from '@renderer/api/types'
import { NODE_CARD_COPY, UPDATE_REGISTRAR_COPY } from '@renderer/constants/masternodeNodes'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'

const harness = vi.hoisted(() => ({
  index: 0,
  states: [] as unknown[],
}))

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: <T,>(initial: T) => {
    const index = harness.index++
    if (!(index in harness.states)) harness.states[index] = initial
    return [harness.states[index], (update: T | ((previous: T) => T)) => {
      harness.states[index] = typeof update === 'function'
        ? (update as (previous: T) => T)(harness.states[index] as T)
        : update
    }]
  },
  useMemo: (factory: () => unknown) => factory(),
}))

vi.mock('@renderer/api', () => ({
  API: {
    updateMasternodeRegistrar: vi.fn(),
  },
}))
vi.mock('@renderer/contexts/AuthContext', () => ({
  useAuth: () => ({ status: { network: 'testnet', selectedWalletId: 'wallet-1' } }),
}))
vi.mock('@renderer/hooks/useMasternodes', () => ({
  refreshMasternodes: vi.fn(),
}))
vi.mock('@renderer/hooks/useWalletAddressOptions', () => ({
  useWalletAddressOptions: () => ({
    options: [],
    badgeFor: () => undefined,
    loading: false,
    err: null,
    retry: vi.fn(),
  }),
}))
vi.mock('@renderer/hooks/useWalletBalance', () => ({
  refreshBalance: vi.fn(),
}))
vi.mock('@renderer/components/dash-ui-kit-extended', () => ({
  CheckIcon: () => React.createElement('span', { 'data-testid': 'check-icon' }),
  HighlightedIdentifier: ({ children, className }: Record<string, unknown>) =>
    React.createElement('span', { 'data-testid': 'highlighted-identifier', className }, children as ReactNode),
  Text: ({ as, children, className }: Record<string, unknown>) =>
    React.createElement(typeof as === 'string' ? as : 'span', { className }, children as ReactNode),
  Tooltip: ({ label, children }: Record<string, unknown>) =>
    React.createElement('mock-tooltip', { label }, children as ReactNode),
  InfoCircleIcon: () => React.createElement('span', { 'data-testid': 'info-icon' }),
}))
vi.mock('@renderer/components/dash-ui-kit-extended/icons', () => ({
  ChevronIcon: () => React.createElement('span'),
  CopyIcon2: () => React.createElement('span'),
  ExternalLinkIcon: () => React.createElement('span'),
}))
vi.mock('@renderer/components/ui/ContextMenu', () => ({
  default: ({ children }: Record<string, unknown>) => React.createElement('div', null, children as ReactNode),
}))
vi.mock('@renderer/components/ui/CopyButton', () => ({
  default: () => React.createElement('button', { type: 'button' }),
}))
vi.mock('@renderer/components/ui/CustomBadge', () => ({
  default: ({ text }: Record<string, unknown>) => React.createElement('span', null, text as string),
}))
vi.mock('@renderer/components/ui/ShareBar', () => ({
  default: () => React.createElement('div'),
}))
vi.mock('@renderer/components/ui/StatusPill', () => ({
  default: ({ children }: Record<string, unknown>) => React.createElement('span', null, children as ReactNode),
}))
vi.mock('@renderer/components/pages/masternodes/nodes/MasternodeTypeIcon', () => ({
  default: () => React.createElement('span'),
}))
vi.mock('@renderer/components/pages/transfer/RecipientInput', () => ({
  default: (props: Record<string, unknown>) =>
    React.createElement('input', {
      type: 'text',
      'data-testid': 'recipient-input',
      'aria-label': props.ariaLabel,
      value: props.value,
      onChange: (e: { target: { value: string } }) => (props.onChange as (v: string) => void)(e.target.value),
    }),
}))
vi.mock('@renderer/components/modal/SignedActionModal', () => ({
  default: (props: Record<string, unknown>) => {
    const edit = props.edit as { content: ReactNode; continueLabel: string; canContinue: boolean }
    return React.createElement(
      'div',
      { 'data-testid': 'signed-action-modal', 'data-can-continue': String(edit.canContinue) },
      React.createElement('div', { 'data-testid': 'modal-edit' }, edit.content),
      React.createElement('div', { 'data-testid': 'modal-summary' }, props.summary as ReactNode),
    )
  },
}))

import NodeCard from '@renderer/components/pages/masternodes/nodes/NodeCard'
import NodeTableRow from '@renderer/components/pages/masternodes/nodes/NodeTableRow'
import UpdateRegistrarModal from '@renderer/components/pages/masternodes/nodes/UpdateRegistrarModal'

type UiElement = ReactElement<Record<string, unknown>>

function expand(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(expand)
  if (!isValidElement<Record<string, unknown>>(node)) return node
  if (typeof node.type === 'function') {
    return expand((node.type as (props: Record<string, unknown>) => ReactNode)(node.props))
  }
  return React.cloneElement(node, {}, expand(node.props.children as ReactNode))
}

function elements(node: ReactNode): UiElement[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}

function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join('')
  if (isValidElement<Record<string, unknown>>(node)) return text(node.props.children as ReactNode)
  return typeof node === 'string' || typeof node === 'number' ? String(node) : ''
}

const payeeAddr = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 1), 'testnet', true).getAddress()
const ownerAddr = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 2), 'testnet', true).getAddress()
const votingAddr = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 3), 'testnet', true).getAddress()
const collateralAddr = PrivateKey.fromBytes(Uint8Array.from({ length: 32 }, (_, i) => i + 4), 'testnet', true).getAddress()
const currentOperatorKey = '11'.repeat(48)
const updatedOperatorKey = '22'.repeat(48)

function makeNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: 'aa'.repeat(32),
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'bb'.repeat(32),
    collateralVout: 0,
    collateralAddress: collateralAddr,
    serviceAddress: '45.67.89.10:19999',
    countryCode: null,
    payeeAddress: payeeAddr,
    ownerAddress: ownerAddr,
    votingAddress: votingAddr,
    operatorPublicKey: currentOperatorKey,
    ownerKeyIndex: 0,
    votingKeyIndex: null,
    operatorKeyIndex: null,
    importedRoles: ['operator', 'voting'],
    importedSigningRoles: ['operator'],
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: 100,
    lastPaidTime: 1_750_000_000,
    registeredHeight: 50,
    isShared: false,
    shares: null,
    ...overrides,
  }
}

beforeEach(() => {
  vi.stubGlobal('React', React)
  harness.states = []
  harness.index = 0
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('NodeCard and NodeTableRow role pills', () => {
  it('renders clean Owner, Operator, Voting labels without origin text in NodeCard and NodeTableRow', () => {
    const node = makeNode({
      ownerKeyIndex: 0,
      operatorKeyIndex: null,
      votingKeyIndex: null,
      importedRoles: ['operator', 'voting'],
      importedSigningRoles: ['operator'],
    })

    const cardTree = expand(NodeCard({ node, now: 1_750_000_060_000, onOpen: () => {} }))
    const cardRoles = elements(cardTree).find(el => el.props['aria-label'] === NODE_CARD_COPY.rolesLabel)!
    const cardRoleText = text(cardRoles)
    expect(cardRoleText).toBe('OwnerOperatorVoting')
    expect(cardRoleText).not.toContain(NODE_CARD_COPY.walletOriginShort)
    expect(cardRoleText).not.toContain(NODE_CARD_COPY.importedOriginShort)
    expect(cardRoleText).not.toContain(NODE_CARD_COPY.watchOnlyOriginShort)
    expect(cardRoleText).not.toContain(NODE_CARD_COPY.externalOriginShort)

    const rowTree = expand(NodeTableRow({ node, now: 1_750_000_060_000, onOpen: () => {} }))
    const rowRoles = elements(rowTree).find(el => el.props['aria-label'] === NODE_CARD_COPY.rolesLabel)!
    expect(text(rowRoles)).toBe('OwnerOperatorVoting')
    expect(elements(rowRoles).some(el => el.type === 'mock-tooltip')).toBe(false)
  })
})

describe('UpdateRegistrarModal layout and PoSe-ban warning', () => {
  function renderModal(node: MasternodeDto): ReactNode {
    harness.index = 0
    return expand(UpdateRegistrarModal({ walletId: 'wallet-1', node, open: true, onClose: () => {} }))
  }

  it('starts custom checkboxes checked for external keys and switches to auto-derived wallet labels when unchecked', () => {
    const enabledNode = makeNode({ status: 'ENABLED', operatorKeyIndex: null, votingKeyIndex: null })
    let tree = renderModal(enabledNode)

    const editSection = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    const editClasses = elements(editSection)
      .map(el => (typeof el.props.className === 'string' ? el.props.className : ''))
      .join(' ')
    expect(editClasses).not.toContain(SURFACE_SECTION)
    expect(editClasses).not.toContain('dash-block-3')

    const checkboxes = elements(editSection).filter(el => el.type === 'input' && el.props.type === 'checkbox')
    expect(checkboxes).toHaveLength(2)
    expect(checkboxes[0].props.checked).toBe(true)
    expect(checkboxes[1].props.checked).toBe(true)
    expect(text(editSection)).toContain(UPDATE_REGISTRAR_COPY.customPublicKeyCheckbox)
    expect(text(editSection)).toContain(UPDATE_REGISTRAR_COPY.customAddressCheckbox)

    const payoutInput = elements(editSection).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.payoutSection)!
    const operatorInput = elements(editSection).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.operatorSection)!
    const votingInput = elements(editSection).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.votingSection)!
    expect(payoutInput.props.value).toBe(payeeAddr)
    expect(operatorInput.props.value).toBe(currentOperatorKey)
    expect(votingInput.props.value).toBe(votingAddr)
    expect(text(editSection)).not.toContain(UPDATE_REGISTRAR_COPY.operatorBanWarningTitle)

    ;(operatorInput.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: updatedOperatorKey } })
    tree = renderModal(enabledNode)
    const editAfterOpChange = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    expect(text(editAfterOpChange)).toContain(UPDATE_REGISTRAR_COPY.operatorBanWarningTitle)

    const summaryAfterOpChange = elements(tree).find(el => el.props['data-testid'] === 'modal-summary')!
    expect(text(summaryAfterOpChange)).toContain(updatedOperatorKey)
    expect(text(summaryAfterOpChange)).toContain(votingAddr)

    const checkboxesAfterOpChange = elements(editAfterOpChange).filter(el => el.type === 'input' && el.props.type === 'checkbox')
    ;(checkboxesAfterOpChange[0].props.onChange as (e: { target: { checked: boolean } }) => void)({ target: { checked: false } })
    ;(checkboxesAfterOpChange[1].props.onChange as (e: { target: { checked: boolean } }) => void)({ target: { checked: false } })

    tree = renderModal(enabledNode)
    const editWalletKeys = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    const opWalletInput = elements(editWalletKeys).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.operatorSection)!
    const votingWalletInput = elements(editWalletKeys).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.votingSection)!
    expect(opWalletInput.props.value).toBe(UPDATE_REGISTRAR_COPY.walletOperatorKeyAutoDerived)
    expect(opWalletInput.props.disabled).toBe(true)
    expect(votingWalletInput.props.value).toBe(UPDATE_REGISTRAR_COPY.walletVotingKeyAutoDerived)
    expect(votingWalletInput.props.disabled).toBe(true)

    const summaryWalletKeys = elements(tree).find(el => el.props['data-testid'] === 'modal-summary')!
    expect(text(summaryWalletKeys)).toContain(UPDATE_REGISTRAR_COPY.walletOperatorKeyAutoDerived)
    expect(text(summaryWalletKeys)).toContain(UPDATE_REGISTRAR_COPY.walletVotingKeyAutoDerived)
  })

  it('starts custom checkboxes unchecked for wallet keys and triggers PoSe warning only when enabled node operator key changes', () => {
    harness.states = []
    const walletNode = makeNode({
      status: 'ENABLED',
      operatorKeyIndex: 0,
      votingKeyIndex: 0,
      importedRoles: [],
      importedSigningRoles: [],
    })
    let tree = renderModal(walletNode)

    const editSection = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    const checkboxes = elements(editSection).filter(el => el.type === 'input' && el.props.type === 'checkbox')
    expect(checkboxes).toHaveLength(2)
    expect(checkboxes[0].props.checked).toBe(false)
    expect(checkboxes[1].props.checked).toBe(false)

    const opInput = elements(editSection).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.operatorSection)!
    const votingInput = elements(editSection).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.votingSection)!
    expect(opInput.props.value).toBe(UPDATE_REGISTRAR_COPY.walletOperatorKeyAutoDerived)
    expect(opInput.props.disabled).toBe(true)
    expect(votingInput.props.value).toBe(UPDATE_REGISTRAR_COPY.walletVotingKeyAutoDerived)
    expect(votingInput.props.disabled).toBe(true)
    expect(text(editSection)).not.toContain(UPDATE_REGISTRAR_COPY.operatorBanWarningTitle)

    ;(checkboxes[0].props.onChange as (e: { target: { checked: boolean } }) => void)({ target: { checked: true } })
    tree = renderModal(walletNode)
    const editCustomEnabled = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    const customOpInput = elements(editCustomEnabled).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.operatorSection)!
    expect(customOpInput.props.disabled).toBe(false)
    expect(customOpInput.props.value).toBe('')

    ;(customOpInput.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: updatedOperatorKey } })
    tree = renderModal(walletNode)
    const editCustomEntered = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    expect(text(editCustomEntered)).toContain(UPDATE_REGISTRAR_COPY.operatorBanWarningTitle)

    const summaryCustom = elements(tree).find(el => el.props['data-testid'] === 'modal-summary')!
    expect(text(summaryCustom)).toContain(updatedOperatorKey)
    expect(text(summaryCustom)).toContain(votingAddr)
  })

  it('hides the PoSe-ban warning for POSE_BANNED nodes even when operator key changes', () => {
    harness.states = []
    const bannedNode = makeNode({ status: 'POSE_BANNED', operatorKeyIndex: 0, votingKeyIndex: 0 })
    let tree = renderModal(bannedNode)
    const editSection = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    const checkboxes = elements(editSection).filter(el => el.type === 'input' && el.props.type === 'checkbox')
    ;(checkboxes[0].props.onChange as (e: { target: { checked: boolean } }) => void)({ target: { checked: true } })

    tree = renderModal(bannedNode)
    const editCustom = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    const operatorInput = elements(editCustom).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.operatorSection)!
    ;(operatorInput.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: updatedOperatorKey } })

    tree = renderModal(bannedNode)
    const editAfterOpChange = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    expect(text(editAfterOpChange)).not.toContain(UPDATE_REGISTRAR_COPY.operatorBanWarningTitle)
  })

  it('hides missing-payout error on open when payeeAddress is null until edited, and shows Keep vs Wallet vs External labels', () => {
    harness.states = []
    const nullPayeeWalletNode = makeNode({
      payeeAddress: null,
      operatorKeyIndex: 0,
      votingKeyIndex: 0,
      importedRoles: [],
      importedSigningRoles: [],
    })
    let tree = renderModal(nullPayeeWalletNode)
    const editInitial = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    expect(editInitial.props).toBeDefined()
    expect(text(editInitial)).not.toContain('Enter a payout address')
    expect(text(editInitial)).toContain('Keep current')
    expect(text(editInitial)).toContain('New address')

    const payoutInput = elements(editInitial).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.payoutSection)!
    ;(payoutInput.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: 'X' } })
    tree = renderModal(nullPayeeWalletNode)
    const editAfterTyping = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    const payoutInputAfter = elements(editAfterTyping).find(el => el.props['aria-label'] === UPDATE_REGISTRAR_COPY.payoutSection)!
    ;(payoutInputAfter.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: '' } })

    tree = renderModal(nullPayeeWalletNode)
    const editAfterClearing = elements(tree).find(el => el.props['data-testid'] === 'modal-edit')!
    expect(text(editAfterClearing)).toContain('Enter a payout address')
  })
})
