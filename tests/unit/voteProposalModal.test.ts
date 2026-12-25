import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import type { MasternodeDto, ProposalDto, ProposalTally, VoteResult } from '../../src/renderer/src/api/types'
import { VOTE_OUTCOME_STYLES, VOTE_PROPOSAL_COPY } from '../../src/renderer/src/constants/governanceProposals'
import { SignedActionDoneTone } from '../../src/renderer/src/enums/SignedActionDoneTone'
import type { SignedActionDoneView } from '../../src/renderer/src/types/SignedActionModal'

const harness = vi.hoisted(() => ({
  index: 0,
  states: [] as unknown[],
  nodes: [] as MasternodeDto[],
  tally: null as ProposalTally | null,
}))

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: <T>(initial: T | (() => T)) => {
    const index = harness.index++
    if (!(index in harness.states)) {
      harness.states[index] = typeof initial === 'function' ? (initial as () => T)() : initial
    }
    return [harness.states[index], (update: T | ((previous: T) => T)) => {
      harness.states[index] = typeof update === 'function'
        ? (update as (previous: T) => T)(harness.states[index] as T)
        : update
    }]
  },
  useMemo: <T>(factory: () => T) => factory(),
}))

vi.mock('@renderer/api', () => ({
  API: { voteProposal: vi.fn() },
}))

vi.mock('@renderer/components/dash-ui-kit-extended', () => ({
  CheckIcon: 'check-icon',
  CircleProcessIcon: 'circle-process-icon',
  CrossIcon: 'cross-icon',
  HighlightedIdentifier: 'identifier',
  Text: 'span',
}))

vi.mock('@renderer/components/modal/SignedActionModal', () => ({
  default: 'signed-action-modal',
}))

vi.mock('@renderer/components/ui/CheckRow', () => ({ default: 'check-row' }))
vi.mock('@renderer/components/ui/CustomBadge', () => ({ default: 'custom-badge' }))

vi.mock('@renderer/hooks/useMasternodes', () => ({
  useMasternodes: () => ({ nodes: harness.nodes }),
}))

vi.mock('@renderer/hooks/useAdresses', () => ({
  useWalletAddressSet: () => new Set<string>(),
}))

vi.mock('@renderer/hooks/useGovernanceProposals', () => ({
  useProposalTally: () => ({ tally: harness.tally, loading: false, err: null, retry: vi.fn() }),
  refreshProposalTally: vi.fn(),
}))

import VoteProposalModal from '../../src/renderer/src/components/pages/dao/proposals/VoteProposalModal'

const sampleProposal: ProposalDto = {
  hash: 'a'.repeat(64),
  collateralHash: 'b'.repeat(64),
  name: 'dash-core-funding',
  url: 'https://www.dashcentral.org/p/dash-core-funding',
  startEpoch: 1_700_000_000,
  endEpoch: 1_700_864_000,
  paymentAddress: 'XpaymentAddress111111111111111111111',
  paymentDuffs: 100_000_000_000n,
  createdAt: 1_699_900_000,
}

const sampleNode: MasternodeDto = {
  proTxHash: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  type: 'Regular',
  status: 'ENABLED',
  posePenaltyScore: 0,
  collateralTxid: 'c'.repeat(64),
  collateralVout: 0,
  collateralAddress: 'Xcollateral',
  serviceAddress: '203.0.113.10:9999',
  countryCode: null,
  payeeAddress: 'Xpayee',
  ownerAddress: 'Xowner',
  votingAddress: 'Xvoting',
  operatorPublicKey: 'd'.repeat(96),
  ownerKeyIndex: 0,
  votingKeyIndex: 0,
  operatorKeyIndex: 0,
  importedRoles: [],
  importedSigningRoles: [],
  platformNodeId: null,
  platformP2PPort: null,
  platformHttpPort: null,
  lastPaidBlock: 100,
  lastPaidTime: 1000,
  registeredHeight: 50,
  isShared: false,
  shares: [],
}

function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}

function textValues(node: ReactNode): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]
  if (Array.isArray(node)) return node.flatMap(textValues)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return textValues(node.props.children as ReactNode)
}

function renderModal() {
  harness.index = 0
  return VoteProposalModal({
    walletId: 'wallet-1',
    proposal: sampleProposal,
    open: true,
    onClose: vi.fn(),
  })
}

beforeEach(() => {
  vi.stubGlobal('React', React)
  harness.states = []
  harness.nodes = [sampleNode]
  harness.tally = null
})

afterEach(() => vi.unstubAllGlobals())

describe('VoteProposalModal', () => {
  it('renders 3 vertical radio options (Yes, No, Abstain) with aria-checked and switches outcome on click', () => {
    const initial = renderModal()
    const edit = initial.props.edit as { content: ReactNode }
    const nodes = elements(edit.content)

    const radiogroup = nodes.find(node => node.props.role === 'radiogroup')
    expect(radiogroup).toBeDefined()
    expect(radiogroup!.props['aria-label']).toBe(VOTE_PROPOSAL_COPY.outcomeLabel)
    expect(radiogroup!.props.className).toContain('flex-col')

    const radios = nodes.filter(node => node.type === 'button' && node.props.role === 'radio')
    expect(radios).toHaveLength(3)
    expect(radios.map(r => r.props['aria-checked'])).toEqual([true, false, false])
    expect(radios.map(r => textValues(r)[0])).toEqual(['Yes', 'No', 'Abstain'])
    expect(radios[0].props.className).toContain(VOTE_OUTCOME_STYLES.yes.selectedClass)
    expect(radios[1].props.className).toContain(VOTE_OUTCOME_STYLES.no.unselectedClass)
    expect(radios[2].props.className).toContain(VOTE_OUTCOME_STYLES.abstain.unselectedClass)

    // Click 'No'
    ;(radios[1].props.onClick as () => void)()
    const afterNo = renderModal()
    const noRadios = elements((afterNo.props.edit as { content: ReactNode }).content)
      .filter(node => node.type === 'button' && node.props.role === 'radio')
    expect(noRadios.map(r => r.props['aria-checked'])).toEqual([false, true, false])
    expect(noRadios[1].props.className).toContain(VOTE_OUTCOME_STYLES.no.selectedClass)

    // Click 'Abstain'
    ;(noRadios[2].props.onClick as () => void)()
    const afterAbstain = renderModal()
    const abstainRadios = elements((afterAbstain.props.edit as { content: ReactNode }).content)
      .filter(node => node.type === 'button' && node.props.role === 'radio')
    expect(abstainRadios.map(r => r.props['aria-checked'])).toEqual([false, false, true])
    expect(abstainRadios[2].props.className).toContain(VOTE_OUTCOME_STYLES.abstain.selectedClass)
  })

  it('renders live tally counts and share percentages when useProposalTally returns tally data', () => {
    harness.tally = { yes: 12, no: 3, abstain: 5 }
    const tree = renderModal()
    const edit = tree.props.edit as { content: ReactNode }
    const radios = elements(edit.content).filter(node => node.type === 'button' && node.props.role === 'radio')

    expect(textValues(radios[0])).toEqual(['Yes', 'Approve funding from the Dash treasury', '12 votes', '60%'])
    expect(textValues(radios[1])).toEqual(['No', 'Vote against funding this proposal', '3 votes', '15%'])
    expect(textValues(radios[2])).toEqual(['Abstain', 'Record participation without changing net score', '5 votes', '25%'])
  })

  it('omits tally counts when tally is null', () => {
    harness.tally = null
    const tree = renderModal()
    const edit = tree.props.edit as { content: ReactNode }
    const radios = elements(edit.content).filter(node => node.type === 'button' && node.props.role === 'radio')

    expect(textValues(radios[0])).toEqual(['Yes', 'Approve funding from the Dash treasury'])
    expect(textValues(radios[1])).toEqual(['No', 'Vote against funding this proposal'])
    expect(textValues(radios[2])).toEqual(['Abstain', 'Record participation without changing net score'])
  })

  it('renders full non-truncated proTxHash in renderDone body with Success or Partial tone', () => {
    const fullHash = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210'
    const tree = renderModal()
    const renderDone = tree.props.renderDone as (results: VoteResult[]) => SignedActionDoneView
    const done = renderDone([{ proTxHash: fullHash, peers: 8, accepted: 7 }])

    expect(done.tone).toBe(SignedActionDoneTone.Success)
    expect(done.headline).toBe(VOTE_PROPOSAL_COPY.doneHeadline)
    expect(done.details).toBeUndefined()
    expect(textValues(done.body)).toContain(fullHash)
    expect(textValues(done.body)).toContain(`7/8 ${VOTE_PROPOSAL_COPY.peersKeptSuffix}`)

    const partial = renderDone([{ proTxHash: fullHash, peers: 8, accepted: 0 }])
    expect(partial.tone).toBe(SignedActionDoneTone.Partial)
    expect(partial.headline).toBe(VOTE_PROPOSAL_COPY.partialHeadline)
    expect(textValues(partial.body)).toContain(`0/8 ${VOTE_PROPOSAL_COPY.peersKeptSuffix}`)
  })
})
