import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, KeyIcon, PlusIcon } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import PageHeader from '@renderer/components/ui/PageHeader'
import PageTabs from '@renderer/components/ui/PageTabs'
import { UNMATCHED_IMPORTED_KEYS_COPY } from '@renderer/constants/masternodeNodes'
import {
  MASTERNODE_PARAMS,
  MASTERNODES_HEADER_COPY,
  MASTERNODES_PAGE_SIZE,
  MASTERNODES_TAB_LABELS,
} from '@renderer/constants/masternodes'
import { MASTERNODE_STATS_OVERVIEW_COPY } from '@renderer/constants/masternodeStats'
import {
  PAGE_HEADER_PRIMARY_BUTTON_CLASS,
  PAGE_HEADER_SECONDARY_BUTTON_CLASS,
  PAGE_HEADERS,
} from '@renderer/constants/pageHeaders'
import { SCROLL_CONTAINER_ID } from '@renderer/constants/scrollIndicator'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { MasternodesTab } from '@renderer/enums/Masternodes'
import { prefetchAddresses, useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { useDetailScrollRestore } from '@renderer/hooks/useDetailScrollRestore'
import { useImportedMasternodeKeys, useMasternodes, useUnmatchedImportedMasternodeKeys } from '@renderer/hooks/useMasternodes'
import { prefetchReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import type { MasternodesNavigationState } from '@renderer/types/MasternodeNodes'
import type { MasternodesPageProps } from '@renderer/types/MasternodeScreens'
import type { PageTabItem } from '@renderer/types/PageTabs'
import {
  formatStakeDashLabel,
  nodeImportedKeys,
  sharedMasternodes,
  soloMasternodes,
  unmatchedImportedKeysTitle,
} from '@renderer/utils/masternodeNodes'
import { getOrCreateRegisterWizardState, setRegisterWizardActive } from '@renderer/utils/masternodeRegistrationDraft'
import { resolveMasternodesViewFlags, summarizeWalletMasternodes } from '@renderer/utils/masternodeStatsView'
import { withParams } from '@renderer/utils/searchParams'
import ManageMasternodeKeysModal from './nodes/ManageMasternodeKeysModal'
import NodeDetail from './nodes/NodeDetail'
import NodesTab from './nodes/NodesTab'
import RegisterMasternodeWizard from './nodes/RegisterMasternodeWizard'
import RemoveImportedKeysModal from './nodes/RemoveImportedKeysModal'
import UnmatchedImportedKeysModal from './nodes/UnmatchedImportedKeysModal'
import MasternodesOverview from './overview/MasternodesOverview'
import ParticipateSharedWizard from './shared/ParticipateSharedWizard'
import SharedTab from './shared/SharedTab'

export default function MasternodesPage({ walletId }: MasternodesPageProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? undefined
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [nodeQuery, setNodeQuery] = useState('')
  const [nodeVisibleCount, setNodeVisibleCount] = useState(MASTERNODES_PAGE_SIZE)
  const [sharedQuery, setSharedQuery] = useState('')
  const [sharedVisibleCount, setSharedVisibleCount] = useState(MASTERNODES_PAGE_SIZE)
  const [keysOpen, setKeysOpen] = useState(false)
  const [unmatchedOpen, setUnmatchedOpen] = useState(false)
  const [removeKeysProTxHash, setRemoveKeysProTxHash] = useState<string | null>(null)
  const listPanelRef = useRef<HTMLDivElement>(null)
  const { nodes } = useMasternodes(walletId)
  const { importedKeys } = useImportedMasternodeKeys(walletId)
  const walletAddresses = useWalletAddressSet(walletId)
  const { unmatchedKeys } = useUnmatchedImportedMasternodeKeys(walletId)
  const detail = searchParams.get(MASTERNODE_PARAMS.node)
  const persistedWizard = getOrCreateRegisterWizardState(walletId, network ?? null)
  const { tab, registering, participating } = resolveMasternodesViewFlags({
    detailParam: detail,
    tabParam: searchParams.get(MASTERNODE_PARAMS.tab),
    registerParam: searchParams.get(MASTERNODE_PARAMS.register),
    participateParam: searchParams.get(MASTERNODE_PARAMS.participate),
    persistedWizardActive: persistedWizard.active,
  })
  const saveListScroll = useDetailScrollRestore(detail ?? (registering ? 'register' : participating ? 'participate' : null))

  const soloNodes = useMemo(() => soloMasternodes(nodes), [nodes])
  const sharedNodes = useMemo(() => sharedMasternodes(nodes), [nodes])
  const summary = useMemo(
    () => summarizeWalletMasternodes(nodes, walletAddresses),
    [nodes, walletAddresses],
  )
  const isSharedTab = tab === MasternodesTab.Shared
  const isOverviewTab = tab === MasternodesTab.Overview
  const trailingIsTracked = isOverviewTab
    ? summary.isWatchOnlyPortfolio
    : isSharedTab
      ? summary.sharedStakeDuffs === 0n && summary.trackedSharedStakeDuffs > 0n
      : summary.soloStakeDuffs === 0n && summary.trackedSoloStakeDuffs > 0n
  const trailingStakeDuffs = isOverviewTab
    ? summary.effectiveStakeDuffs
    : isSharedTab
      ? (trailingIsTracked ? summary.trackedSharedStakeDuffs : summary.sharedStakeDuffs)
      : (trailingIsTracked ? summary.trackedSoloStakeDuffs : summary.soloStakeDuffs)
  const trailingStakeLabel = trailingIsTracked
    ? MASTERNODE_STATS_OVERVIEW_COPY.trackedStakePillLabel
    : MASTERNODES_HEADER_COPY.totalStakeLabel

  const removeKeysNode = useMemo(
    () => (removeKeysProTxHash == null ? null : nodes.find(node => node.proTxHash === removeKeysProTxHash) ?? null),
    [nodes, removeKeysProTxHash],
  )
  const removeKeysMatched = useMemo(
    () => (removeKeysNode == null ? [] : nodeImportedKeys(removeKeysNode, importedKeys)),
    [importedKeys, removeKeysNode],
  )

  useEffect(() => {
    setNodeQuery('')
    setNodeVisibleCount(MASTERNODES_PAGE_SIZE)
    setSharedQuery('')
    setSharedVisibleCount(MASTERNODES_PAGE_SIZE)
    setKeysOpen(false)
    setUnmatchedOpen(false)
    setRemoveKeysProTxHash(null)
    prefetchAddresses(walletId).catch(() => {})
    prefetchReceiveRequests(walletId).catch(() => {})
  }, [walletId])

  useEffect(() => {
    if (unmatchedOpen && unmatchedKeys.length === 0) {
      setUnmatchedOpen(false)
    }
  }, [unmatchedOpen, unmatchedKeys.length])

  const selectTab = (next: MasternodesTab): void => {
    setNodeVisibleCount(MASTERNODES_PAGE_SIZE)
    setSharedVisibleCount(MASTERNODES_PAGE_SIZE)
    setSearchParams(prev => withParams(prev, {
      [MASTERNODE_PARAMS.tab]: next === MasternodesTab.Overview ? null : next,
      [MASTERNODE_PARAMS.node]: null,
      [MASTERNODE_PARAMS.register]: null,
      [MASTERNODE_PARAMS.participate]: null,
    }), { replace: true })
  }

  const selectTabFromOverview = (next: MasternodesTab): void => {
    selectTab(next)
    const panel = listPanelRef.current
    const container = document.getElementById(SCROLL_CONTAINER_ID)
    if (panel != null && container != null && panel.getBoundingClientRect().top < container.getBoundingClientRect().top) {
      panel.scrollIntoView({ block: 'start' })
    }
  }

  const openDetail = (value: string): void => {
    saveListScroll()
    const state: MasternodesNavigationState = { fromList: true }
    setSearchParams(prev => withParams(prev, {
      [MASTERNODE_PARAMS.node]: value,
      [MASTERNODE_PARAMS.register]: null,
      [MASTERNODE_PARAMS.participate]: null,
    }), { state })
  }

  const closeDetail = (): void => {
    if ((location.state as MasternodesNavigationState | null)?.fromList === true) {
      navigate(-1)
      return
    }
    setSearchParams(prev => withParams(prev, { [MASTERNODE_PARAMS.node]: null }), { replace: true })
  }

  const openRegister = (): void => {
    saveListScroll()
    setRegisterWizardActive(walletId, network ?? null, true)
    const state: MasternodesNavigationState = { fromList: true }
    setSearchParams(prev => withParams(prev, {
      [MASTERNODE_PARAMS.node]: null,
      [MASTERNODE_PARAMS.participate]: null,
      [MASTERNODE_PARAMS.register]: '1',
    }), { state })
  }

  const closeRegister = (): void => {
    setRegisterWizardActive(walletId, network ?? null, false)
    if ((location.state as MasternodesNavigationState | null)?.fromList === true) {
      navigate(-1)
      return
    }
    setSearchParams(prev => withParams(prev, { [MASTERNODE_PARAMS.register]: null }), { replace: true })
  }

  const openParticipate = (): void => {
    saveListScroll()
    const state: MasternodesNavigationState = { fromList: true }
    setSearchParams(prev => withParams(prev, {
      [MASTERNODE_PARAMS.tab]: MasternodesTab.Shared,
      [MASTERNODE_PARAMS.node]: null,
      [MASTERNODE_PARAMS.register]: null,
      [MASTERNODE_PARAMS.participate]: '1',
    }), { state })
  }

  const closeParticipate = (): void => {
    if ((location.state as MasternodesNavigationState | null)?.fromList === true) {
      navigate(-1)
      return
    }
    setSearchParams(prev => withParams(prev, { [MASTERNODE_PARAMS.participate]: null }), { replace: true })
  }

  const openNodeFromRegister = (proTxHash: string): void => {
    setRegisterWizardActive(walletId, network ?? null, false)
    setSearchParams(prev => withParams(prev, {
      [MASTERNODE_PARAMS.register]: null,
      [MASTERNODE_PARAMS.node]: proTxHash,
    }), { replace: true })
  }

  const tabItems: PageTabItem[] = [
    {
      value: MasternodesTab.Overview,
      label: MASTERNODES_TAB_LABELS[MasternodesTab.Overview],
      content: (
        <MasternodesOverview
          walletId={walletId}
          onRegister={openRegister}
          onParticipate={openParticipate}
          onImport={() => setKeysOpen(true)}
          onSelectTab={selectTabFromOverview}
          onOpenNode={openDetail}
        />
      ),
    },
    {
      value: MasternodesTab.Nodes,
      label: MASTERNODES_TAB_LABELS[MasternodesTab.Nodes],
      count: soloNodes.length,
      content: (
        <NodesTab
          walletId={walletId}
          query={nodeQuery}
          onQueryChange={(query) => { setNodeQuery(query); setNodeVisibleCount(MASTERNODES_PAGE_SIZE) }}
          visibleCount={nodeVisibleCount}
          onShowMore={() => setNodeVisibleCount(count => count + MASTERNODES_PAGE_SIZE)}
          onOpenNode={openDetail}
          onImport={() => setKeysOpen(true)}
          onPrimaryAction={openRegister}
          onRemoveImportedKeys={setRemoveKeysProTxHash}
        />
      ),
    },
    {
      value: MasternodesTab.Shared,
      label: MASTERNODES_TAB_LABELS[MasternodesTab.Shared],
      count: sharedNodes.length,
      content: (
        <SharedTab
          walletId={walletId}
          query={sharedQuery}
          onQueryChange={(query) => { setSharedQuery(query); setSharedVisibleCount(MASTERNODES_PAGE_SIZE) }}
          visibleCount={sharedVisibleCount}
          onShowMore={() => setSharedVisibleCount(count => count + MASTERNODES_PAGE_SIZE)}
          onOpenNode={openDetail}
          onImport={() => setKeysOpen(true)}
          onPrimaryAction={openParticipate}
          onRemoveImportedKeys={setRemoveKeysProTxHash}
        />
      ),
    },
  ]

  return (
    <div className={'relative flex flex-col pb-12'}>
      <div className={'px-12'}>
        {detail != null ? (
          <NodeDetail walletId={walletId} proTxHash={detail} onBack={closeDetail} />
        ) : registering ? (
          <RegisterMasternodeWizard
            key={walletId}
            walletId={walletId}
            onBack={closeRegister}
            onOpenNode={openNodeFromRegister}
          />
        ) : participating ? (
          <ParticipateSharedWizard
            key={walletId}
            walletId={walletId}
            network={status?.network ?? 'mainnet'}
            onBack={closeParticipate}
          />
        ) : (
          <>
            <PageHeader
              title={PAGE_HEADERS.masternodes.title}
              subtitle={MASTERNODES_HEADER_COPY.subtitle}
              actions={(
                <div className={'flex items-center gap-2'}>
                  <button
                    type={'button'}
                    onClick={() => setKeysOpen(true)}
                    className={PAGE_HEADER_SECONDARY_BUTTON_CLASS}
                  >
                    <KeyIcon size={12} color={'currentColor'} />
                    {MASTERNODES_HEADER_COPY.importButton}
                  </button>
                  <button
                    type={'button'}
                    onClick={isSharedTab ? openParticipate : openRegister}
                    className={PAGE_HEADER_PRIMARY_BUTTON_CLASS}
                  >
                    <PlusIcon size={10} color={'currentColor'} />
                    {isSharedTab ? MASTERNODES_HEADER_COPY.participateButton : MASTERNODES_HEADER_COPY.registerButton}
                  </button>
                </div>
              )}
            />
            {unmatchedKeys.length > 0 && (
              <Alert
                tone={AlertTone.Info}
                icon={<KeyIcon size={16} color={'currentColor'} />}
                title={unmatchedImportedKeysTitle(unmatchedKeys.length)}
                description={UNMATCHED_IMPORTED_KEYS_COPY.bannerDescription}
                className={'mb-4'}
                actions={(
                  <Button
                    type={'button'}
                    size={'compact'}
                    colorScheme={'lightBlue-mint'}
                    onClick={() => setUnmatchedOpen(true)}
                    className={'rounded-[.75rem]'}
                  >
                    {UNMATCHED_IMPORTED_KEYS_COPY.bannerAction}
                  </Button>
                )}
              />
            )}
            <div ref={listPanelRef} className={`relative ${SURFACE_PANEL}`}>
              <PageTabs
                items={tabItems}
                value={tab}
                onValueChange={next => selectTab(next as MasternodesTab)}
                trailing={(
                  <div className={'inline-flex items-center gap-1.5 rounded-lg bg-dash-primary-dark-blue/4 px-3 py-1 text-xs whitespace-nowrap dark:bg-white/6'}>
                    <span className={'font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
                      {trailingStakeLabel}
                    </span>
                    <span className={'font-extrabold tabular-nums dash-text-default'}>
                      {formatStakeDashLabel(trailingStakeDuffs)}
                    </span>
                  </div>
                )}
              />
            </div>
          </>
        )}
      </div>
      {keysOpen && <ManageMasternodeKeysModal walletId={walletId} open={keysOpen} onClose={() => setKeysOpen(false)} />}
      {unmatchedOpen && unmatchedKeys.length > 0 && (
        <UnmatchedImportedKeysModal
          walletId={walletId}
          unmatchedKeys={unmatchedKeys}
          open={unmatchedOpen}
          onClose={() => setUnmatchedOpen(false)}
        />
      )}
      {removeKeysNode != null && removeKeysMatched.length > 0 && (
        <RemoveImportedKeysModal
          walletId={walletId}
          node={removeKeysNode}
          matchedKeys={removeKeysMatched}
          open
          onClose={() => setRemoveKeysProTxHash(null)}
          onNodeRemoved={() => setRemoveKeysProTxHash(null)}
        />
      )}
    </div>
  )
}
