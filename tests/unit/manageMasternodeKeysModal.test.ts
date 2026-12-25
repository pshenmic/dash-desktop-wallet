import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { PrivateKey } from 'dash-core-sdk'
import type { ImportedMasternodeKeyDto, MasternodeDto, NetworkMasternodeDto } from '@renderer/api/types'
import {
  KEY_CARD_ERROR_CLASS,
  KEY_CARD_MATCHED_CLASS,
  KEY_CARD_NEUTRAL_CLASS,
  KEY_CHECK_POLL_MS,
  KEY_IMPORT_COPY,
  KEY_INPUT_CONTAINER_CLASS,
} from '@renderer/constants/masternodeKeys'
import { MANAGE_KEYS_COPY } from '@renderer/constants/masternodeNodes'
import { CHIP_ACTION } from '@renderer/constants/surfaces'

const sampleSecret1 = Uint8Array.from({ length: 32 }, (_, idx) => idx + 1)
const sampleSecret2 = Uint8Array.from({ length: 32 }, (_, idx) => idx + 11)
const testnetWif1 = PrivateKey.fromBytes(sampleSecret1, 'testnet', true).toWIF()
const testnetAddress1 = PrivateKey.fromWIF(testnetWif1).getAddress()
const testnetWif2 = PrivateKey.fromBytes(sampleSecret2, 'testnet', true).toWIF()
const testnetAddress2 = PrivateKey.fromWIF(testnetWif2).getAddress()
const mainnetWif = PrivateKey.fromBytes(sampleSecret1, 'mainnet', true).toWIF()
const mainnetAddress = PrivateKey.fromWIF(mainnetWif).getAddress()
const sampleBlsHex = '00'.repeat(31) + '01'
const sampleBlsBasicPub = '97f1d3a73197d7942695638c4fa9ac0fc3688c4f9774b905a14e3a3f171bac586c55e83ff97a1aeffb3af00adb22c6bb'

function makeWalletNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: 'c'.repeat(64),
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: 'd'.repeat(64),
    collateralVout: 0,
    collateralAddress: 'yCollateralAddr',
    serviceAddress: '203.0.113.10:19999',
    countryCode: 'US',
    payeeAddress: 'yPayeeAddr',
    ownerAddress: testnetAddress1,
    votingAddress: 'yVotingAddr',
    operatorPublicKey: sampleBlsBasicPub,
    ownerKeyIndex: null,
    votingKeyIndex: null,
    operatorKeyIndex: null,
    importedRoles: ['owner'],
    importedSigningRoles: [],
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
    countryCode: null,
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
  walletNodes: [] as MasternodeDto[],
  checkMasternodeKey: vi.fn(),
  verifyWalletPassword: vi.fn(),
  importMasternodeKey: vi.fn(),
  removeMasternodeKey: vi.fn(),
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
  CloseIcon: 'close-icon',
  ErrorIcon: 'error-icon',
  EvoServerIcon: 'evo-server-icon',
  HighlightedIdentifier: 'highlighted-identifier',
  InfoCircleIcon: 'info-circle-icon',
  KeyIcon: 'key-icon',
  ServerIcon: 'server-icon',
  Text: 'span',
}))
vi.mock('@renderer/components/ui/Alert', () => ({ default: 'alert' }))
vi.mock('@renderer/components/ui/CopyButton', () => ({ default: 'copy-button' }))
vi.mock('@renderer/components/ui/CopyableError', () => ({ default: 'copyable-error' }))
vi.mock('@renderer/components/ui/CountryFlag', () => ({ default: 'country-flag' }))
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
  useMasternodes: () => ({ nodes: modalHarness.walletNodes }),
  refreshImportedMasternodeKeys: (...args: unknown[]) => modalHarness.refreshImportedMasternodeKeys(...args),
  refreshMasternodes: (...args: unknown[]) => modalHarness.refreshMasternodes(...args),
  refreshUnmatchedImportedMasternodeKeys: (...args: unknown[]) => modalHarness.refreshUnmatchedImportedMasternodeKeys(...args),
}))
vi.mock('@renderer/api', () => ({
  API: {
    checkMasternodeKey: (...args: unknown[]) => modalHarness.checkMasternodeKey(...args),
    verifyWalletPassword: (...args: unknown[]) => modalHarness.verifyWalletPassword(...args),
    importMasternodeKey: (...args: unknown[]) => modalHarness.importMasternodeKey(...args),
    removeMasternodeKey: (...args: unknown[]) => modalHarness.removeMasternodeKey(...args),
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

function renderModal(
  open = true,
  pendingShares?: readonly { index: number; ownerAddress: string }[],
): ReactElement<Record<string, unknown>> {
  modalHarness.stateIndex = 0
  modalHarness.refIndex = 0
  modalHarness.effectIndex = 0
  modalHarness.pendingEffects = []
  const tree = ManageMasternodeKeysModal({ walletId: 'wallet-1', open, onClose: vi.fn(), pendingShares })
  const pending = modalHarness.pendingEffects.splice(0)
  for (const run of pending) run()
  return tree
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve()
  }
}

async function renderAndFlush(
  open = true,
  pendingShares?: readonly { index: number; ownerAddress: string }[],
): Promise<ReactElement<Record<string, unknown>>[]> {
  let tree = renderModal(open, pendingShares)
  await flushMicrotasks()
  tree = renderModal(open, pendingShares)
  await flushMicrotasks()
  tree = renderModal(open, pendingShares)
  return elements(tree)
}

function findDraftInput(nodes: ReactElement<Record<string, unknown>>[]): ReactElement<Record<string, unknown>> {
  return nodes.find(node => node.type === 'input')!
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
  modalHarness.walletNodes = []
  modalHarness.checkMasternodeKey.mockReset().mockResolvedValue([])
  modalHarness.verifyWalletPassword.mockReset().mockResolvedValue(true)
  modalHarness.importMasternodeKey.mockReset().mockResolvedValue([])
  modalHarness.removeMasternodeKey.mockReset().mockResolvedValue(undefined)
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
  it('renders unified container with plain monospace input, key icon header, and no Show/Hide masking', async () => {
    const initialNodes = await renderAndFlush()
    expect(initialNodes.some(node => node.type === 'key-icon')).toBe(true)
    expect(initialNodes.some(node => node.props.className === KEY_INPUT_CONTAINER_CLASS)).toBe(true)
    expect(initialNodes.some(node => node.type === 'textarea')).toBe(false)

    const input = findDraftInput(initialNodes)
    expect(input.props.style).toBeUndefined()
    expect(String(input.props.className)).toContain('font-mono')
    expect(initialNodes.some(node => node.props.children === MANAGE_KEYS_COPY.showKeys)).toBe(false)
    expect(initialNodes.some(node => node.props.children === MANAGE_KEYS_COPY.hideKeys)).toBe(false)

    ;(input.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: testnetWif1 } })
    const afterCommit = await renderAndFlush()
    expect(afterCommit.some(node => node.type === 'segmented-control')).toBe(false)
    expect(afterCommit.some(node => node.props.children === MANAGE_KEYS_COPY.showKeys)).toBe(false)
    const identifiers = afterCommit
      .filter(n => n.type === 'highlighted-identifier')
      .map(n => n.props.children)
    expect(identifiers).toContain(testnetWif1)
    expect(findDraftInput(afterCommit).props.value).toBe('')
  })

  it('allows immediate import with Owner/Voting toggle while list is syncing, polls every 3000ms, and upgrades when list arrives', async () => {
    vi.useFakeTimers()
    const node = makeNetworkNode({ proTxHash: '1'.repeat(64), ownerAddress: testnetAddress1 })
    modalHarness.checkMasternodeKey.mockResolvedValue(null)

    const initial = await renderAndFlush()
    const input = findDraftInput(initial)
    ;(input.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: testnetWif1 } })

    const syncingNodes = await renderAndFlush()
    expect(syncingNodes.some(n => String(n.props.className).includes(KEY_CARD_NEUTRAL_CLASS))).toBe(true)
    expect(syncingNodes.some(n => n.props.className === KEY_CARD_ERROR_CLASS)).toBe(false)
    expect(syncingNodes.some(n => n.type === 'spinner')).toBe(true)
    const syncingBadges = syncingNodes.filter(n => n.type === 'custom-badge').map(n => n.props.text)
    expect(syncingBadges).toContain(KEY_IMPORT_COPY.listSyncingBadge)
    expect(syncingNodes.some(n => n.type === 'button' && n.props.children === 'Owner')).toBe(true)
    expect(syncingNodes.some(n => n.type === 'button' && n.props.children === 'Voting')).toBe(true)

    const pwdWhileSyncing = syncingNodes.find(n => n.type === 'password-field')!
    ;(pwdWhileSyncing.props.onChange as (v: string) => void)('secret-pw')
    const readyWhileSyncing = elements(renderModal())
    const actionsWhileSyncing = readyWhileSyncing.find(n => n.type === 'modal-actions')!
    expect((actionsWhileSyncing.props.primary as { label: string; disabled: boolean }).label).toBe('Import (1) key')
    expect((actionsWhileSyncing.props.primary as { disabled: boolean }).disabled).toBe(false)

    modalHarness.checkMasternodeKey.mockImplementation(async (_w: string, role: string) => (role === 'owner' ? [node] : []))
    await vi.advanceTimersByTimeAsync(KEY_CHECK_POLL_MS)
    const matchedNodes = await renderAndFlush()

    expect(matchedNodes.some(n => n.type === 'spinner')).toBe(false)
    expect(matchedNodes.some(n => n.props.className === KEY_CARD_MATCHED_CLASS)).toBe(true)
    const actionsReady = matchedNodes.find(n => n.type === 'modal-actions')!
    expect((actionsReady.props.primary as { label: string; disabled: boolean }).label).toBe('Import matched (1) key')
    expect((actionsReady.props.primary as { disabled: boolean }).disabled).toBe(false)
  })

  it('imports WIF (with Voting role) and BLS keys directly while list is syncing', async () => {
    modalHarness.checkMasternodeKey.mockResolvedValue(null)
    modalHarness.importMasternodeKey.mockResolvedValue(null)

    const initial = await renderAndFlush()
    const input = findDraftInput(initial)
    ;(input.props.onPaste as (e: { clipboardData: { getData: () => string }; preventDefault: () => void }) => void)({
      clipboardData: { getData: () => `${testnetWif1}\n${sampleBlsHex}` },
      preventDefault: vi.fn(),
    })

    const nodes = await renderAndFlush()
    expect(nodes.some(n => n.props.className === KEY_CARD_ERROR_CLASS)).toBe(false)
    const badges = nodes.filter(n => n.type === 'custom-badge').map(n => n.props.text)
    expect(badges.filter(t => t === KEY_IMPORT_COPY.listSyncingBadge)).toHaveLength(2)
    expect(badges).toContain('Operator')

    const votingRoleBtn = nodes.find(n => n.type === 'button' && n.props.children === 'Voting')!
    ;(votingRoleBtn.props.onClick as () => void)()
    const afterRolePick = await renderAndFlush()
    const pwd = afterRolePick.find(n => n.type === 'password-field')!
    ;(pwd.props.onChange as (v: string) => void)('pw-sync')

    const ready = elements(renderModal())
    const actions = ready.find(n => n.type === 'modal-actions')!
    expect((actions.props.primary as { label: string; disabled: boolean }).label).toBe('Import (2) keys')
    expect((actions.props.primary as { disabled: boolean }).disabled).toBe(false)

    ;(actions.props.primary as { onClick: () => void }).onClick()
    await flushMicrotasks()

    expect(modalHarness.importMasternodeKey).toHaveBeenCalledTimes(2)
    expect(modalHarness.importMasternodeKey).toHaveBeenNthCalledWith(1, 'wallet-1', 'voting', testnetWif1, 'pw-sync')
    expect(modalHarness.importMasternodeKey).toHaveBeenNthCalledWith(2, 'wallet-1', 'operator', sampleBlsHex, 'pw-sync')
  })

  it('keeps invalid, network-mismatch, and RPC-error blocks red and non-importable while allowing pre-registration unmatched keys with Owner/Voting toggle', async () => {
    const longGarbage = 'not_a_valid_key_' + 'z'.repeat(32)
    modalHarness.checkMasternodeKey.mockImplementation(async (_w: string, role: string, key: string) => {
      if (key === testnetWif2 && role === 'owner') throw new Error('RPC failed')
      return []
    })

    const initial = await renderAndFlush()
    const input = findDraftInput(initial)
    const preventDefault = vi.fn()
    ;(input.props.onPaste as (e: { clipboardData: { getData: () => string }; preventDefault: () => void }) => void)({
      clipboardData: { getData: () => `${testnetWif1}\n${testnetWif2}\n${mainnetWif}\n${longGarbage}` },
      preventDefault,
    })
    expect(preventDefault).toHaveBeenCalledTimes(1)

    const nodes = await renderAndFlush()
    const redCards = nodes.filter(n => n.props.className === KEY_CARD_ERROR_CLASS)
    expect(redCards).toHaveLength(3)
    expect(nodes.filter(n => n.type === 'error-icon')).toHaveLength(3)
    expect(nodes.some(n => n.type === 'copyable-error')).toBe(false)

    const identifiers = nodes
      .filter(n => n.type === 'highlighted-identifier')
      .map(n => n.props.children)
    expect(identifiers).toContain(testnetWif1)
    expect(identifiers).toContain(testnetWif2)
    expect(identifiers).toContain(mainnetWif)
    expect(identifiers).toContain(longGarbage)
    expect(identifiers).toContain(testnetAddress1)
    expect(identifiers).not.toContain(mainnetAddress)
    expect(nodes.some(n => n.props.children === 'RPC failed')).toBe(true)
    expect(nodes.some(n => n.props.children === KEY_IMPORT_COPY.mainnetKeyShort)).toBe(true)
    expect(nodes.some(n => n.props.children === KEY_IMPORT_COPY.invalidKeyShort)).toBe(true)

    const badges = nodes.filter(n => n.type === 'custom-badge').map(n => n.props.text)
    expect(badges).toContain(KEY_IMPORT_COPY.noOnChainMatchBadge)

    const votingRoleBtn = nodes.find(n => n.type === 'button' && n.props.children === 'Voting')!
    ;(votingRoleBtn.props.onClick as () => void)()
    const afterRolePick = await renderAndFlush()
    const pwd = afterRolePick.find(n => n.type === 'password-field')!
    ;(pwd.props.onChange as (v: string) => void)('pw-123')
    const readyNodes = elements(renderModal())

    const removeInvalidBtn = readyNodes.find(n => n.type === 'button' && n.props.className === CHIP_ACTION)!
    expect(removeInvalidBtn.props.children).toBe('Remove invalid (3)')

    const actions = readyNodes.find(n => n.type === 'modal-actions')!
    expect((actions.props.primary as { label: string; disabled: boolean }).label).toBe('Import (1) key')
    expect((actions.props.primary as { disabled: boolean }).disabled).toBe(false)
    ;(actions.props.primary as { onClick: () => void }).onClick()
    await flushMicrotasks()
    expect(modalHarness.importMasternodeKey).toHaveBeenCalledTimes(1)
    expect(modalHarness.importMasternodeKey).toHaveBeenCalledWith('wallet-1', 'voting', testnetWif1, 'pw-123')
  })

  it('auto-matches pending shared registration share owner keys with Owner role', async () => {
    modalHarness.checkMasternodeKey.mockResolvedValue([])
    const pendingShares = [{ index: 1, ownerAddress: testnetAddress1 }]
    const initial = await renderAndFlush(true, pendingShares)
    const input = findDraftInput(initial)
    ;(input.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: testnetWif1 } })

    const nodes = await renderAndFlush(true, pendingShares)
    expect(nodes.some(n => n.props.className === KEY_CARD_MATCHED_CLASS)).toBe(true)
    expect(nodes.some(n => n.props.children === 'Pending shared registration · Share #2')).toBe(true)
    const badges = nodes.filter(n => n.type === 'custom-badge').map(n => n.props.text)
    expect(badges).toContain('Owner')
    expect(badges).toContain(KEY_IMPORT_COPY.pendingShareBadge)

    const pwd = nodes.find(n => n.type === 'password-field')!
    ;(pwd.props.onChange as (v: string) => void)('pw-share')
    const ready = elements(renderModal(true, pendingShares))
    const actions = ready.find(n => n.type === 'modal-actions')!
    ;(actions.props.primary as { onClick: () => void }).onClick()
    await flushMicrotasks()
    expect(modalHarness.importMasternodeKey).toHaveBeenCalledWith('wallet-1', 'owner', testnetWif1, 'pw-share')
  })

  it('supports Remove invalid button, single block removal, Enter, Backspace, and Blur commits', async () => {
    const matchedNode = makeNetworkNode({ proTxHash: '1'.repeat(64), ownerAddress: testnetAddress1 })
    modalHarness.checkMasternodeKey.mockImplementation(async (_w: string, role: string, key: string) => {
      if (key === testnetWif1 && role === 'owner') return [matchedNode]
      return []
    })

    const initial = await renderAndFlush()
    const input = findDraftInput(initial)

    ;(input.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: 'bad-draft' } })
    const afterTyping = elements(renderModal())
    const enterPreventDefault = vi.fn()
    ;(findDraftInput(afterTyping).props.onKeyDown as (e: { key: string; preventDefault: () => void }) => void)({
      key: 'Enter',
      preventDefault: enterPreventDefault,
    })
    expect(enterPreventDefault).toHaveBeenCalledTimes(1)

    const afterEnter = await renderAndFlush()
    ;(findDraftInput(afterEnter).props.onChange as (e: { target: { value: string } }) => void)({ target: { value: 'blur-draft' } })
    const beforeBlur = elements(renderModal())
    ;(findDraftInput(beforeBlur).props.onBlur as () => void)()

    const afterBlur = await renderAndFlush()
    ;(findDraftInput(afterBlur).props.onPaste as (e: { clipboardData: { getData: () => string }; preventDefault: () => void }) => void)({
      clipboardData: { getData: () => `${testnetWif1}\n${mainnetWif}` },
      preventDefault: vi.fn(),
    })

    const mixedNodes = await renderAndFlush()
    expect(mixedNodes.filter(n => n.props.className === KEY_CARD_ERROR_CLASS)).toHaveLength(3)
    expect(mixedNodes.filter(n => n.props.className === KEY_CARD_MATCHED_CLASS)).toHaveLength(1)

    const removeInvalidBtn = mixedNodes.find(n => n.type === 'button' && n.props.className === CHIP_ACTION)!
    expect(removeInvalidBtn.props.children).toBe('Remove invalid (3)')
    ;(removeInvalidBtn.props.onClick as () => void)()

    const afterRemoveInvalid = await renderAndFlush()
    expect(afterRemoveInvalid.filter(n => n.props.className === KEY_CARD_ERROR_CLASS)).toHaveLength(0)
    expect(afterRemoveInvalid.filter(n => n.props.className === KEY_CARD_MATCHED_CLASS)).toHaveLength(1)
    expect(afterRemoveInvalid.some(n => n.props.className === CHIP_ACTION)).toBe(false)

    ;(findDraftInput(afterRemoveInvalid).props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: testnetWif2 },
    })
    const twoBlocks = await renderAndFlush()
    expect(twoBlocks.filter(n => n.type === 'close-icon')).toHaveLength(2)

    const bsPreventDefault = vi.fn()
    ;(findDraftInput(twoBlocks).props.onKeyDown as (e: { key: string; preventDefault: () => void }) => void)({
      key: 'Backspace',
      preventDefault: bsPreventDefault,
    })
    expect(bsPreventDefault).toHaveBeenCalledTimes(1)

    const oneBlock = await renderAndFlush()
    expect(oneBlock.filter(n => n.type === 'close-icon')).toHaveLength(1)

    const removeBtn = oneBlock.find(n => n.type === 'button' && n.props['aria-label'] === KEY_IMPORT_COPY.removeKeyLabel)!
    ;(removeBtn.props.onClick as () => void)()
    const emptyAgain = await renderAndFlush()
    expect(emptyAgain.filter(n => n.type === 'close-icon')).toHaveLength(0)
  })

  it('renders green card with full private key, role-specific identifier label, multiple matched nodes, Evo/Server icons, Unassigned service, dual roles, and full proTxHash', async () => {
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
    const input = findDraftInput(initial)
    ;(input.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: testnetWif1 } })

    const nodes = await renderAndFlush()
    expect(nodes.some(n => n.props.className === KEY_CARD_MATCHED_CLASS)).toBe(true)
    expect(nodes.some(n => n.type === 'server-icon')).toBe(true)
    expect(nodes.some(n => n.type === 'evo-server-icon')).toBe(true)
    expect(nodes.some(n => n.props.children === 'Unassigned')).toBe(true)
    expect(nodes.some(n => n.props.children === '203.0.113.55:19999')).toBe(true)
    expect(nodes.some(n => n.props.children === 'Owner & voting address')).toBe(true)

    const identifiers = nodes
      .filter(n => n.type === 'highlighted-identifier')
      .map(n => n.props.children)
    expect(identifiers).toContain(testnetWif1)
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
    const input = findDraftInput(initial)
    ;(input.props.onPaste as (e: { clipboardData: { getData: () => string }; preventDefault: () => void }) => void)({
      clipboardData: { getData: () => `${testnetWif1}\n${testnetWif2}\n${sampleBlsHex}` },
      preventDefault: vi.fn(),
    })

    const matched = await renderAndFlush()
    const matchedIdentifiers = matched
      .filter(n => n.type === 'highlighted-identifier')
      .map(n => n.props.children)
    expect(matched.some(n => n.props.children === 'Operator public key')).toBe(false)
    expect(matchedIdentifiers).not.toContain(nodeBls.operatorPublicKey)
    expect(matchedIdentifiers).toContain(sampleBlsHex)
    expect(matchedIdentifiers).toContain(hash2)
    expect(matched.some(n => n.props.children === 'Owner & voting address')).toBe(true)
    expect(matched.some(n => n.props.children === 'Owner address')).toBe(true)
    expect(matchedIdentifiers).toContain(testnetAddress1)
    expect(matchedIdentifiers).toContain(testnetAddress2)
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

  it('renders Voting address for voting-only WIF blocks and omits derived public identifier row for matched BLS operator blocks', async () => {
    const votingHash = '4'.repeat(64)
    const blsHash = '5'.repeat(64)
    const blsPubKey = '97f1d3a73197d7942695638c4fa9ac0fc3688c4f9774b905a14e3a3f171bac586c55e83ff97a1aeffb3af00adb22c6bb'

    modalHarness.checkMasternodeKey.mockImplementation(async (_w: string, role: string, key: string) => {
      if (key === testnetWif1 && role === 'voting') {
        return [makeNetworkNode({ proTxHash: votingHash, votingAddress: testnetAddress1 })]
      }
      if (key === sampleBlsHex && role === 'operator') {
        return [makeNetworkNode({ proTxHash: blsHash, operatorPublicKey: blsPubKey })]
      }
      return []
    })

    const initial = await renderAndFlush()
    const input = findDraftInput(initial)
    ;(input.props.onPaste as (e: { clipboardData: { getData: () => string }; preventDefault: () => void }) => void)({
      clipboardData: { getData: () => `${testnetWif1}\n${sampleBlsHex}` },
      preventDefault: vi.fn(),
    })

    const nodes = await renderAndFlush()
    const identifiers = nodes
      .filter(n => n.type === 'highlighted-identifier')
      .map(n => n.props.children)

    expect(nodes.some(n => n.props.children === 'Voting address')).toBe(true)
    expect(identifiers).toContain(testnetAddress1)
    expect(nodes.some(n => n.props.children === 'Operator public key')).toBe(false)
    expect(identifiers).not.toContain(blsPubKey)
    expect(identifiers).toContain(sampleBlsHex)
    expect(identifiers).toContain(votingHash)
    expect(identifiers).toContain(blsHash)
  })

  it('hides password field and imports watch-only address and BLS public key without calling verifyWalletPassword', async () => {
    const matchedNode = makeNetworkNode({
      proTxHash: '7'.repeat(64),
      ownerAddress: testnetAddress1,
      operatorPublicKey: sampleBlsBasicPub,
      countryCode: 'DE',
    })
    modalHarness.checkMasternodeKey.mockImplementation(async (_w: string, role: string) => {
      if (role === 'owner' || role === 'operator') return [matchedNode]
      return []
    })
    modalHarness.importMasternodeKey.mockResolvedValue([matchedNode])

    const initial = await renderAndFlush()
    const input = findDraftInput(initial)
    ;(input.props.onPaste as (e: { clipboardData: { getData: () => string }; preventDefault: () => void }) => void)({
      clipboardData: { getData: () => `${testnetAddress1}\n${sampleBlsBasicPub}` },
      preventDefault: vi.fn(),
    })

    const nodes = await renderAndFlush()
    expect(nodes.some(n => n.type === 'password-field')).toBe(false)
    expect(nodes.some(n => n.type === 'country-flag' && n.props.code === 'DE')).toBe(true)
    const badges = nodes.filter(n => n.type === 'custom-badge').map(n => n.props.text)
    expect(badges.filter(t => t === KEY_IMPORT_COPY.watchOnlyBadge)).toHaveLength(2)

    const actions = nodes.find(n => n.type === 'modal-actions')!
    expect((actions.props.primary as { disabled: boolean }).disabled).toBe(false)
    expect((actions.props.primary as { label: string }).label).toBe('Import matched (2) keys')

    ;(actions.props.primary as { onClick: () => void }).onClick()
    await flushMicrotasks()

    expect(modalHarness.verifyWalletPassword).not.toHaveBeenCalled()
    expect(modalHarness.importMasternodeKey).toHaveBeenCalledTimes(2)
    expect(modalHarness.importMasternodeKey).toHaveBeenNthCalledWith(1, 'wallet-1', 'owner', testnetAddress1)
    expect(modalHarness.importMasternodeKey).toHaveBeenNthCalledWith(2, 'wallet-1', 'operator', sampleBlsBasicPub)
  })

  it('requires password for mixed watch-only and signing imports and omits password on the watch-only entry', async () => {
    modalHarness.checkMasternodeKey.mockResolvedValue([])
    modalHarness.importMasternodeKey.mockResolvedValue([])

    const initial = await renderAndFlush()
    const input = findDraftInput(initial)
    ;(input.props.onPaste as (e: { clipboardData: { getData: () => string }; preventDefault: () => void }) => void)({
      clipboardData: { getData: () => `${testnetAddress1}\n${sampleBlsHex}` },
      preventDefault: vi.fn(),
    })

    const nodes = await renderAndFlush()
    const pwd = nodes.find(n => n.type === 'password-field')!
    expect(pwd).toBeDefined()
    ;(pwd.props.onChange as (v: string) => void)('mix-pw')

    const ready = elements(renderModal())
    const actions = ready.find(n => n.type === 'modal-actions')!
    ;(actions.props.primary as { onClick: () => void }).onClick()
    await flushMicrotasks()

    expect(modalHarness.verifyWalletPassword).toHaveBeenCalledWith('wallet-1', 'mix-pw')
    expect(modalHarness.importMasternodeKey).toHaveBeenNthCalledWith(1, 'wallet-1', 'owner', testnetAddress1)
    expect(modalHarness.importMasternodeKey).toHaveBeenNthCalledWith(2, 'wallet-1', 'operator', sampleBlsHex, 'mix-pw')
  })

  it('renders Upgrade badge when pasting signing WIF for an existing watch-only imported key', async () => {
    modalHarness.importedKeys = [{ role: 'owner', publicKey: testnetAddress1, hasPrivateKey: false }]
    modalHarness.checkMasternodeKey.mockImplementation(async (_w: string, role: string) =>
      role === 'owner' ? [makeNetworkNode({ ownerAddress: testnetAddress1 })] : [],
    )

    const initial = await renderAndFlush()
    const input = findDraftInput(initial)
    ;(input.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: testnetWif1 } })

    const nodes = await renderAndFlush()
    const badges = nodes.filter(n => n.type === 'custom-badge').map(n => n.props.text)
    expect(badges).toContain(KEY_IMPORT_COPY.upgradeBadge)
    expect(badges).not.toContain(KEY_IMPORT_COPY.alreadyImportedBadge)
    expect(nodes.some(n => n.type === 'password-field')).toBe(true)
  })

  it('renders Imported keys tab with empty state, matched keys, CountryFlag, CopyButton, and Remove action refreshing all caches', async () => {
    const emptyInitial = await renderAndFlush()
    const importedTabEmpty = emptyInitial.find(n => n.type === 'button' && n.props.role === 'tab' && n.props['aria-controls'] === 'modal-id-panel-imported')!
    ;(importedTabEmpty.props.onClick as () => void)()
    const emptyPanel = await renderAndFlush()
    expect(emptyPanel.some(n => n.props.children === KEY_IMPORT_COPY.importedKeysEmptyTitle)).toBe(true)

    resetHarness()
    const watchOnlyKey: ImportedMasternodeKeyDto = { role: 'owner', publicKey: testnetAddress1, hasPrivateKey: false }
    const signingKey: ImportedMasternodeKeyDto = { role: 'operator', publicKey: sampleBlsBasicPub, hasPrivateKey: true }
    const matchedNode = makeWalletNode({
      proTxHash: '9'.repeat(64),
      ownerAddress: testnetAddress1,
      operatorPublicKey: sampleBlsBasicPub,
      countryCode: 'NL',
    })
    modalHarness.importedKeys = [watchOnlyKey, signingKey]
    modalHarness.walletNodes = [matchedNode]

    const initial = await renderAndFlush()
    const importedTab = initial.find(n => n.type === 'button' && n.props.role === 'tab' && n.props['aria-controls'] === 'modal-id-panel-imported')!
    ;(importedTab.props.onClick as () => void)()

    const nodes = await renderAndFlush()
    const badges = nodes.filter(n => n.type === 'custom-badge').map(n => n.props.text)
    expect(badges).toContain('Owner')
    expect(badges).toContain('Operator')
    expect(badges).toContain(KEY_IMPORT_COPY.watchOnlyBadge)
    expect(badges).toContain(KEY_IMPORT_COPY.signingBadge)
    expect(nodes.some(n => n.type === 'country-flag' && n.props.code === 'NL')).toBe(true)

    const identifiers = nodes.filter(n => n.type === 'highlighted-identifier').map(n => n.props.children)
    expect(identifiers).toContain(testnetAddress1)
    expect(identifiers).toContain(sampleBlsBasicPub)
    expect(identifiers).toContain(matchedNode.proTxHash)

    const copyButtons = nodes.filter(n => n.type === 'copy-button')
    expect(copyButtons.map(b => b.props.text)).toEqual([testnetAddress1, sampleBlsBasicPub])

    const removeButtons = nodes.filter(n => n.type === 'button' && n.props.children === KEY_IMPORT_COPY.removeButton)
    expect(removeButtons).toHaveLength(2)
    ;(removeButtons[0].props.onClick as () => void)()
    await flushMicrotasks()

    expect(modalHarness.removeMasternodeKey).toHaveBeenCalledWith('wallet-1', watchOnlyKey)
    expect(modalHarness.refreshImportedMasternodeKeys).toHaveBeenCalledWith('wallet-1')
    expect(modalHarness.refreshUnmatchedImportedMasternodeKeys).toHaveBeenCalledWith('wallet-1')
    expect(modalHarness.refreshMasternodes).toHaveBeenCalledWith('wallet-1')
  })
})
