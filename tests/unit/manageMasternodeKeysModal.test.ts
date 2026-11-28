import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { PrivateKey } from 'dash-core-sdk'
import type { ImportedMasternodeKeyDto, NetworkMasternodeDto } from '@renderer/api/types'
import {
  KEY_CARD_ERROR_CLASS,
  KEY_CARD_MATCHED_CLASS,
  KEY_CHECK_POLL_MS,
  KEY_IMPORT_COPY,
} from '@renderer/constants/masternodeKeys'
import { MANAGE_KEYS_COPY } from '@renderer/constants/masternodeNodes'

const sampleSecret1 = Uint8Array.from({ length: 32 }, (_, idx) => idx + 1)
const sampleSecret2 = Uint8Array.from({ length: 32 }, (_, idx) => idx + 11)
const testnetWif1 = PrivateKey.fromBytes(sampleSecret1, 'testnet', true).toWIF()
const testnetAddress1 = PrivateKey.fromWIF(testnetWif1).getAddress()
const testnetWif2 = PrivateKey.fromBytes(sampleSecret2, 'testnet', true).toWIF()
const testnetAddress2 = PrivateKey.fromWIF(testnetWif2).getAddress()
const mainnetWif = PrivateKey.fromBytes(sampleSecret1, 'mainnet', true).toWIF()
const mainnetAddress = PrivateKey.fromWIF(mainnetWif).getAddress()
const sampleBlsHex = '00'.repeat(31) + '01'

function makeNetworkNode(overrides: Partial<NetworkMasternodeDto> = {}): NetworkMasternodeDto {
  return {
    proTxHash: 'a'.repeat(64),
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'b'.repeat(64),
    collateralVout: 0,
    collateralAddress: 'yCollateralAddr',
    serviceAddress: '203.0.113.10:19999',
    payeeAddress: 'yPayeeAddr',
    ownerAddress: 'yOwnerAddr',
    votingAddress: 'yVotingAddr',
    operatorPublicKey: '89'.repeat(48),
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: 0,
    lastPaidTime: 0,
    registeredHeight: null,
    isShared: false,
    shares: null,
    ...overrides,
  }
}

const modalHarness = vi.hoisted(() => ({
  stateIndex: 0,
  states: [] as unknown[],
  refIndex: 0,
  refs: [] as { current: unknown }[],
  effectIndex: 0,
  effects: [] as { deps: unknown[] | undefined; cleanup?: (() => void) | void }[],
  pendingEffects: [] as (() => void)[],
  importedKeys: [] as ImportedMasternodeKeyDto[],
  checkMasternodeKey: vi.fn(),
  verifyWalletPassword: vi.fn(),
  importMasternodeKey: vi.fn(),
  refreshImportedMasternodeKeys: vi.fn(),
  refreshMasternodes: vi.fn(),
  refreshUnmatchedImportedMasternodeKeys: vi.fn(),
}))

function depsChanged(prev: unknown[] | undefined, next: unknown[] | undefined): boolean {
  if (prev == null || next == null) return true
  if (prev.length !== next.length) return true
  return next.some((item, idx) => !Object.is(item, prev[idx]))
}

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useId: () => 'modal-id',
  useState: <T>(initial: T) => {
    const idx = modalHarness.stateIndex++
    if (!(idx in modalHarness.states)) {
      modalHarness.states[idx] = typeof initial === 'function' ? (initial as () => T)() : initial
    }
    return [
      modalHarness.states[idx],
      (update: T | ((prev: T) => T)) => {
        modalHarness.states[idx] = typeof update === 'function'
          ? (update as (prev: T) => T)(modalHarness.states[idx] as T)
          : update
      },
    ]
  },
  useRef: <T>(initial: T) => {
    const idx = modalHarness.refIndex++
    if (!(idx in modalHarness.refs)) modalHarness.refs[idx] = { current: initial }
    return modalHarness.refs[idx]
  },
  useMemo: <T>(factory: () => T) => factory(),
  useEffect: (fn: () => (() => void) | void, deps?: unknown[]) => {
    const idx = modalHarness.effectIndex++
    const prev = modalHarness.effects[idx]
    if (!prev || depsChanged(prev.deps, deps)) {
      modalHarness.pendingEffects.push(() => {
        if (prev?.cleanup) prev.cleanup()
        const cleanup = fn()
        modalHarness.effects[idx] = { deps, cleanup }
      })
    }
  },
}))

vi.mock('@renderer/components/dash-ui-kit-extended', () => ({
  Button: 'button',
  CheckIcon: 'check-icon',
  EvoServerIcon: 'evo-server-icon',
  HighlightedIdentifier: 'highlighted-identifier',
  InfoCircleIcon: 'info-circle-icon',
  ServerIcon: 'server-icon',
  Text: 'span',
}))
vi.mock('@renderer/components/ui/Alert', () => ({ default: 'alert' }))
vi.mock('@renderer/components/ui/CopyableError', () => ({ default: 'copyable-error' }))
vi.mock('@renderer/components/ui/CustomBadge', () => ({ default: 'custom-badge' }))
vi.mock('@renderer/components/ui/Modal', () => ({ default: 'modal' }))
vi.mock('@renderer/components/ui/ModalActions', () => ({ default: 'modal-actions' }))
vi.mock('@renderer/components/ui/PasswordField', () => ({ default: 'password-field' }))
vi.mock('@renderer/components/ui/Spinner', () => ({ default: 'spinner' }))

vi.mock('@renderer/contexts/AuthContext', () => ({
  useAuth: () => ({ status: { network: 'testnet' } }),
}))
vi.mock('@renderer/contexts/ConnectionModeContext', () => ({
  useConnectionModeContext: () => ({ desired: 'p2p', setDesired: vi.fn() }),
}))
vi.mock('@renderer/hooks/useMasternodes', () => ({
  useImportedMasternodeKeys: () => ({ importedKeys: modalHarness.importedKeys }),
  refreshImportedMasternodeKeys: (...args: unknown[]) => modalHarness.refreshImportedMasternodeKeys(...args),
  refreshMasternodes: (...args: unknown[]) => modalHarness.refreshMasternodes(...args),
  refreshUnmatchedImportedMasternodeKeys: (...args: unknown[]) => modalHarness.refreshUnmatchedImportedMasternodeKeys(...args),
}))
vi.mock('@renderer/api', () => ({
  API: {
    checkMasternodeKey: (...args: unknown[]) => modalHarness.checkMasternodeKey(...args),
    verifyWalletPassword: (...args: unknown[]) => modalHarness.verifyWalletPassword(...args),
    importMasternodeKey: (...args: unknown[]) => modalHarness.importMasternodeKey(...args),
  },
}))

import ManageMasternodeKeysModal from '../../src/renderer/src/components/pages/masternodes/nodes/ManageMasternodeKeysModal'

function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [
    node,
    ...elements(node.props.children as ReactNode),
    ...elements(node.props.actions as ReactNode),
  ]
}

function renderModal(open = true): ReactElement<Record<string, unknown>> {
  modalHarness.stateIndex = 0
  modalHarness.refIndex = 0
  modalHarness.effectIndex = 0
  modalHarness.pendingEffects = []
  const tree = ManageMasternodeKeysModal({ walletId: 'wallet-1', open, onClose: vi.fn() })
  const pending = modalHarness.pendingEffects.splice(0)
  for (const run of pending) run()
  return tree
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve()
  }
}

async function renderAndFlush(open = true): Promise<ReactElement<Record<string, unknown>>[]> {
  let tree = renderModal(open)
  await flushMicrotasks()
  tree = renderModal(open)
  await flushMicrotasks()
  tree = renderModal(open)
  return elements(tree)
}

function resetHarness(): void {
  for (const eff of modalHarness.effects) {
    if (eff?.cleanup) eff.cleanup()
  }
  modalHarness.states = []
  modalHarness.refs = []
  modalHarness.effects = []
  modalHarness.pendingEffects = []
  modalHarness.importedKeys = []
  modalHarness.checkMasternodeKey.mockReset().mockResolvedValue([])
  modalHarness.verifyWalletPassword.mockReset().mockResolvedValue(true)
  modalHarness.importMasternodeKey.mockReset().mockResolvedValue([])
  modalHarness.refreshImportedMasternodeKeys.mockReset().mockResolvedValue(undefined)
  modalHarness.refreshMasternodes.mockReset().mockResolvedValue(undefined)
  modalHarness.refreshUnmatchedImportedMasternodeKeys.mockReset().mockResolvedValue(undefined)
}

beforeEach(() => {
  vi.stubGlobal('React', React)
  resetHarness()
})

afterEach(() => {
  for (const eff of modalHarness.effects) {
    if (eff?.cleanup) eff.cleanup()
  }
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ManageMasternodeKeysModal', () => {
  it('displays pasted keys in plain monospace with no Show/Hide masking or manual Owner/Voting control', async () => {
    const initialNodes = await renderAndFlush()
    const textarea = initialNodes.find(node => node.type === 'textarea')!
    expect(textarea.props.style).toBeUndefined()
    expect(String(textarea.props.className)).toContain('font-mono')
    expect(initialNodes.some(node => node.props.children === MANAGE_KEYS_COPY.showKeys)).toBe(false)
    expect(initialNodes.some(node => node.props.children === MANAGE_KEYS_COPY.hideKeys)).toBe(false)

    ;(textarea.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: testnetWif1 } })
    const afterPaste = await renderAndFlush()
    expect(afterPaste.some(node => node.type === 'segmented-control')).toBe(false)
    expect(afterPaste.some(node => node.props.children === MANAGE_KEYS_COPY.showKeys)).toBe(false)
  })

  it('shows syncing spinner, polls every 3000ms when checkMasternodeKey returns null, and unlocks when list arrives', async () => {
    vi.useFakeTimers()
    const node = makeNetworkNode({ proTxHash: '1'.repeat(64), ownerAddress: testnetAddress1 })
    modalHarness.checkMasternodeKey.mockResolvedValue(null)

    const initial = await renderAndFlush()
    const textarea = initial.find(node => node.type === 'textarea')!
    ;(textarea.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: testnetWif1 } })

    const syncingNodes = await renderAndFlush()
    expect(syncingNodes.some(n => n.type === 'spinner')).toBe(true)
    expect(syncingNodes.some(n => n.props.children === KEY_IMPORT_COPY.waitingForSync)).toBe(true)
    const actionsWhileSyncing = syncingNodes.find(n => n.type === 'modal-actions')!
    expect((actionsWhileSyncing.props.primary as { disabled: boolean }).disabled).toBe(true)

    modalHarness.checkMasternodeKey.mockImplementation(async (_w: string, role: string) => (role === 'owner' ? [node] : []))
    await vi.advanceTimersByTimeAsync(KEY_CHECK_POLL_MS)
    const matchedNodes = await renderAndFlush()

    expect(matchedNodes.some(n => n.type === 'spinner')).toBe(false)
    expect(matchedNodes.some(n => n.props.className === KEY_CARD_MATCHED_CLASS)).toBe(true)
    const pwd = matchedNodes.find(n => n.type === 'password-field')!
    ;(pwd.props.onChange as (v: string) => void)('secret-pw')

    const readyNodes = elements(renderModal())
    const actionsReady = readyNodes.find(n => n.type === 'modal-actions')!
    expect((actionsReady.props.primary as { label: string; disabled: boolean }).label).toBe('Import matched (1) key')
    expect((actionsReady.props.primary as { disabled: boolean }).disabled).toBe(false)
  })

  it('renders red non-truncated cards for unmatched, invalid, and network-mismatch keys and never imports them', async () => {
    const longGarbage = 'not_a_valid_key_' + 'z'.repeat(32)
    modalHarness.checkMasternodeKey.mockResolvedValue([])

    const initial = await renderAndFlush()
    const textarea = initial.find(n => n.type === 'textarea')!
    ;(textarea.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: `${testnetWif1}\n${mainnetWif}\n${longGarbage}` },
    })

    const nodes = await renderAndFlush()
    const redCards = nodes.filter(n => n.props.className === KEY_CARD_ERROR_CLASS)
    expect(redCards).toHaveLength(3)

    const identifiers = nodes
      .filter(n => n.type === 'highlighted-identifier')
      .map(n => n.props.children)
    expect(identifiers).toContain(testnetAddress1)
    expect(identifiers).toContain(mainnetAddress)
    expect(identifiers).toContain(longGarbage)
    expect(nodes.some(n => n.props.children === KEY_IMPORT_COPY.noMasternodeFound)).toBe(true)
    expect(nodes.some(n => n.type === 'password-field')).toBe(false)

    const actions = nodes.find(n => n.type === 'modal-actions')!
    expect((actions.props.primary as { label: string; disabled: boolean }).label).toBe('Import matched keys')
    expect((actions.props.primary as { disabled: boolean }).disabled).toBe(true)
    await (actions.props.primary as { onClick: () => Promise<void> }).onClick()
    expect(modalHarness.importMasternodeKey).not.toHaveBeenCalled()
  })

  it('renders green card with multiple matched nodes, Evo/Server icons, Unassigned service, dual roles, and full proTxHash', async () => {
    const hash1 = '1'.repeat(64)
    const hash2 = '2'.repeat(64)
    const node1 = makeNetworkNode({
      proTxHash: hash1,
      type: 'Regular',
      serviceAddress: null,
      ownerAddress: testnetAddress1,
      votingAddress: 'yOtherVoting',
    })
    const node2 = makeNetworkNode({
      proTxHash: hash2,
      type: 'Evo',
      serviceAddress: '203.0.113.55:19999',
      ownerAddress: 'yOtherOwner',
      votingAddress: testnetAddress1,
    })

    modalHarness.checkMasternodeKey.mockImplementation(async (_w: string, role: string) => {
      if (role === 'owner') return [node1]
      if (role === 'voting') return [node2]
      return []
    })

    const initial = await renderAndFlush()
    const textarea = initial.find(n => n.type === 'textarea')!
    ;(textarea.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: testnetWif1 } })

    const nodes = await renderAndFlush()
    expect(nodes.some(n => n.props.className === KEY_CARD_MATCHED_CLASS)).toBe(true)
    expect(nodes.some(n => n.type === 'server-icon')).toBe(true)
    expect(nodes.some(n => n.type === 'evo-server-icon')).toBe(true)
    expect(nodes.some(n => n.props.children === 'Unassigned')).toBe(true)
    expect(nodes.some(n => n.props.children === '203.0.113.55:19999')).toBe(true)

    const identifiers = nodes
      .filter(n => n.type === 'highlighted-identifier')
      .map(n => n.props.children)
    expect(identifiers).toContain(testnetAddress1)
    expect(identifiers).toContain(hash1)
    expect(identifiers).toContain(hash2)

    const badges = nodes.filter(n => n.type === 'custom-badge').map(n => n.props.text)
    expect(badges.filter(t => t === 'Owner').length).toBeGreaterThanOrEqual(2)
    expect(badges.filter(t => t === 'Voting').length).toBeGreaterThanOrEqual(2)
  })

  it('shows Already imported badge when all roles have hasPrivateKey=true, allows watch-only import, and skips unmatched/already-imported on batch submit', async () => {
    const hash1 = '1'.repeat(64)
    const hash2 = '2'.repeat(64)
    const hash3 = '3'.repeat(64)

    const nodeWif1 = makeNetworkNode({
      proTxHash: hash1,
      ownerAddress: testnetAddress1,
      votingAddress: testnetAddress1,
    })
    const nodeBls = makeNetworkNode({
      proTxHash: hash2,
      operatorPublicKey: '97f1d3a73197d7942695638c4fa9ac0fc3688c4f9774b905a14e3a3f171bac586c55e83ff97a1aeffb3af00adb22c6bb',
    })
    const nodeWifFullyImported = makeNetworkNode({
      proTxHash: hash3,
      ownerAddress: testnetAddress2,
      votingAddress: 'yOtherVoting',
    })

    // owner for wif1 is stored with secret, voting is watch-only (hasPrivateKey: false) -> voting remains importable!
    // owner for wif2 is stored with secret -> Already imported badge shown and skipped on submit!
    modalHarness.importedKeys = [
      { role: 'owner', publicKey: testnetAddress1, hasPrivateKey: true },
      { role: 'voting', publicKey: testnetAddress1, hasPrivateKey: false },
      { role: 'owner', publicKey: testnetAddress2, hasPrivateKey: true },
    ]

    modalHarness.checkMasternodeKey.mockImplementation(async (_w: string, role: string, key: string) => {
      if (key === testnetWif1 && (role === 'owner' || role === 'voting')) return [nodeWif1]
      if (key === testnetWif2 && role === 'owner') return [nodeWifFullyImported]
      if (key === sampleBlsHex && role === 'operator') return [nodeBls]
      return []
    })

    const initial = await renderAndFlush()
    const textarea = initial.find(n => n.type === 'textarea')!
    ;(textarea.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: `${testnetWif1}\n${testnetWif2}\n${sampleBlsHex}` },
    })

    const matched = await renderAndFlush()
    const badges = matched.filter(n => n.type === 'custom-badge').map(n => n.props.text)
    expect(badges.filter(t => t === KEY_IMPORT_COPY.alreadyImportedBadge)).toHaveLength(1)

    const pwd = matched.find(n => n.type === 'password-field')!
    ;(pwd.props.onChange as (v: string) => void)('wallet-password')

    const ready = elements(renderModal())
    const actions = ready.find(n => n.type === 'modal-actions')!
    expect((actions.props.primary as { label: string; disabled: boolean }).label).toBe('Import matched (2) keys')
    expect((actions.props.primary as { disabled: boolean }).disabled).toBe(false)

    ;(actions.props.primary as { onClick: () => void }).onClick()
    await flushMicrotasks()

    expect(modalHarness.verifyWalletPassword).toHaveBeenCalledWith('wallet-1', 'wallet-password')
    expect(modalHarness.importMasternodeKey).toHaveBeenCalledTimes(2)
    expect(modalHarness.importMasternodeKey).toHaveBeenNthCalledWith(1, 'wallet-1', 'voting', testnetWif1, 'wallet-password')
    expect(modalHarness.importMasternodeKey).toHaveBeenNthCalledWith(2, 'wallet-1', 'operator', sampleBlsHex, 'wallet-password')
  })
})
