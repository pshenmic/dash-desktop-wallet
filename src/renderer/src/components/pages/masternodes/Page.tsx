import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, KeyIcon, PlusIcon } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import PageHeader from '@renderer/components/ui/PageHeader'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { DASH_UNIT } from '@renderer/constants/balance'
import { MASTERNODE_ENHANCEMENTS_HEADER_COPY } from '@renderer/constants/masternodeEnhancements'
import { UNMATCHED_IMPORTED_KEYS_COPY } from '@renderer/constants/masternodeNodes'
import {
  MASTERNODE_PARAMS,
  MASTERNODES_HEADER_COPY,
  MASTERNODES_PAGE_SIZE,
  MASTERNODES_TAB_LABELS,
} from '@renderer/constants/masternodes'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useI18n } from '@renderer/contexts/I18nContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { MasternodesTab } from '@renderer/enums/Masternodes'
import { prefetchAddresses, useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { useDetailScrollRestore } from '@renderer/hooks/useDetailScrollRestore'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useMasternodes, useUnmatchedImportedMasternodeKeys } from '@renderer/hooks/useMasternodes'
import { useMasternodeRewards } from '@renderer/hooks/useMasternodeRewards'
import { prefetchReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import { creditsToDash } from '@renderer/utils/balance'
import type { MasternodesNavigationState } from '@renderer/types/MasternodeNodes'
import type { MasternodesPageProps } from '@renderer/types/MasternodeScreens'
import {
  calculateTabStakeDuffs,
  formatStakeDashLabel,
  sharedMasternodes,
  soloMasternodes,
  unmatchedImportedKeysTitle,
} from '@renderer/utils/masternodeNodes'
import { getOrCreateRegisterWizardState, setRegisterWizardActive } from '@renderer/utils/masternodeRegistrationDraft'
import { enumParam, withParams } from '@renderer/utils/searchParams'
import ManageMasternodeKeysModal from './nodes/ManageMasternodeKeysModal'
import NodeDetail from './nodes/NodeDetail'
import NodesTab from './nodes/NodesTab'
import RegisterMasternodeWizard from './nodes/RegisterMasternodeWizard'
import UnmatchedImportedKeysModal from './nodes/UnmatchedImportedKeysModal'
import WatchMasternodeModal from './nodes/WatchMasternodeModal'
import WithdrawAllRewardsModal from './nodes/WithdrawAllRewardsModal'
import ParticipateSharedWizard from './shared/ParticipateSharedWizard'
import SharedTab from './shared/SharedTab'

export default function MasternodesPage({ walletId }: MasternodesPageProps): React.JSX.Element {
  const { status } = useAuth()
  const { t } = useI18n()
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
  const [watchOpen, setWatchOpen] = useState(false)
  const [withdrawAllOpen, setWithdrawAllOpen] = useState(false)
  const { nodes } = useMasternodes(walletId)
  const { summary: rewardsSummary } = useMasternodeRewards(walletId)
  const { isBalanceVisible } = useBalanceVisibility()
  const walletAddresses = useWalletAddressSet(walletId)
  const { unmatchedKeys } = useUnmatchedImportedMasternodeKeys(walletId)
  const tab = enumParam(MasternodesTab, searchParams.get(MASTERNODE_PARAMS.tab), MasternodesTab.Nodes)
  const detail = searchParams.get(MASTERNODE_PARAMS.node)
  const persistedWizard = getOrCreateRegisterWizardState(walletId, network ?? null)
  const registering = tab === MasternodesTab.Nodes
    && detail == null
    && (searchParams.get(MASTERNODE_PARAMS.register) === '1'
      || (searchParams.get(MASTERNODE_PARAMS.tab) == null && persistedWizard.active))
  const participating = tab === MasternodesTab.Shared
    && detail == null
    && searchParams.get(MASTERNODE_PARAMS.participate) === '1'
  const saveListScroll = useDetailScrollRestore(detail ?? (registering ? 'register' : participating ? 'participate' : null))

  const soloNodes = useMemo(() => soloMasternodes(nodes), [nodes])
  const sharedNodes = useMemo(() => sharedMasternodes(nodes), [nodes])
  const isSharedTab = tab === MasternodesTab.Shared
  const totalStakeDuffs = useMemo(
    () => calculateTabStakeDuffs(isSharedTab ? sharedNodes : soloNodes, isSharedTab, walletAddresses),
    [isSharedTab, sharedNodes, soloNodes, walletAddresses],
  )

  useEffect(() => {
    setNodeQuery('')
    setNodeVisibleCount(MASTERNODES_PAGE_SIZE)
    setSharedQuery('')
    setSharedVisibleCount(MASTERNODES_PAGE_SIZE)
    setKeysOpen(false)
    setUnmatchedOpen(false)
    setWatchOpen(false)
    setWithdrawAllOpen(false)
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
      [MASTERNODE_PARAMS.tab]: next === MasternodesTab.Nodes ? null : next,
      [MASTERNODE_PARAMS.node]: null,
      [MASTERNODE_PARAMS.register]: null,
      [MASTERNODE_PARAMS.participate]: null,
    }), { replace: true })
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
      [MASTERNODE_PARAMS.tab]: null,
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
      [MASTERNODE_PARAMS.tab]: null,
      [MASTERNODE_PARAMS.register]: null,
      [MASTERNODE_PARAMS.node]: proTxHash,
    }), { replace: true })
  }

  const tabItems = [
    { value: MasternodesTab.Nodes, label: MASTERNODES_TAB_LABELS[MasternodesTab.Nodes], count: soloNodes.length },
    { value: MasternodesTab.Shared, label: MASTERNODES_TAB_LABELS[MasternodesTab.Shared], count: sharedNodes.length },
  ] as const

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
              title={t('pages.masternodes.title')}
              subtitle={t('pages.masternodes.subtitle')}
              actions={(
                <div className={'flex flex-wrap items-center gap-2'}>
                  {rewardsSummary.items.length > 0 && (
                    <button
                      type={'button'}
                      onClick={() => setWithdrawAllOpen(true)}
                      className={'inline-flex h-8 cursor-pointer items-center gap-2 rounded-xl bg-dash-brand/12 px-3 text-sm font-medium text-dash-brand transition-colors hover:bg-dash-brand/18 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
                    >
                      {MASTERNODE_ENHANCEMENTS_HEADER_COPY.withdrawAllButton}
                    </button>
                  )}
                  <button
                    type={'button'}
                    onClick={() => setWatchOpen(true)}
                    className={'inline-flex h-8 cursor-pointer items-center gap-2 rounded-xl bg-dash-primary-dark-blue/6 px-3 text-sm font-medium dash-text-default transition-colors hover:bg-dash-primary-dark-blue/10 dark:bg-white/8 dark:hover:bg-white/12'}
                  >
                    {MASTERNODE_ENHANCEMENTS_HEADER_COPY.watchButton}
                  </button>
                  <button
                    type={'button'}
                    onClick={() => setKeysOpen(true)}
                    className={'inline-flex h-8 cursor-pointer items-center gap-2.5 rounded-xl bg-dash-brand/12 px-3 text-sm font-medium text-dash-brand transition-colors hover:bg-dash-brand/18 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
                  >
                    <KeyIcon size={12} color={'currentColor'} />
                    {MASTERNODES_HEADER_COPY.importButton}
                  </button>
                  <button
                    type={'button'}
                    onClick={isSharedTab ? openParticipate : openRegister}
                    className={'inline-flex h-8 cursor-pointer items-center gap-2.5 rounded-xl bg-dash-brand px-3 text-sm font-medium text-white transition-colors hover:bg-dash-brand/90 dark:bg-dash-mint dark:text-dash-primary-dark-blue dark:hover:bg-dash-mint-hover'}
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
            <div className={`relative flex flex-col gap-5 rounded-3xl p-4 sm:p-[0.9375rem]! ${SURFACE_PANEL}`}>
              <div className={'flex flex-wrap items-center justify-between gap-3 border-b border-dash-primary-dark-blue/10 dark:border-white/12'}>
                <div role={'tablist'} className={'flex items-center gap-7'}>
                  {tabItems.map(item => {
                    const active = tab === item.value
                    return (
                      <button
                        key={item.value}
                        type={'button'}
                        role={'tab'}
                        aria-selected={active}
                        onClick={() => selectTab(item.value)}
                        className={
                          active
                            ? '-mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-dash-brand pb-2.5 text-2xl font-medium tracking-[-0.03em] dash-text-default dark:border-dash-mint'
                            : '-mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-transparent pb-2.5 text-2xl font-medium tracking-[-0.03em] text-dash-primary-dark-blue/32 transition-colors hover:text-dash-primary-dark-blue/60 dark:text-white/32 dark:hover:text-white/60'
                        }
                      >
                        <span>{item.label}</span>
                        <span
                          className={
                            active
                              ? 'min-w-8 rounded-full bg-dash-brand/12 px-2 py-0.5 text-center text-sm font-semibold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'
                              : 'min-w-8 rounded-full bg-dash-primary-dark-blue/4 px-2 py-0.5 text-center text-sm font-semibold text-dash-primary-dark-blue/32 dark:bg-white/6 dark:text-white/32'
                          }
                        >
                          {item.count}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className={'mb-2.5 flex flex-wrap items-center gap-2'}>
                  {rewardsSummary.totalCredits > 0n && (
                    <div className={'inline-flex items-center gap-1.5 rounded-lg bg-dash-brand/8 px-3 py-1 text-xs whitespace-nowrap dark:bg-dash-mint/12'}>
                      <span className={'font-medium text-dash-brand/80 dark:text-dash-mint/80'}>
                        {MASTERNODE_ENHANCEMENTS_HEADER_COPY.rewardsPillLabel}
                      </span>
                      <span className={'font-extrabold tabular-nums text-dash-brand dark:text-dash-mint'}>
                        <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Rewards hidden'}>
                          {`${creditsToDash(rewardsSummary.totalCredits)} ${DASH_UNIT}`}
                        </SensitiveValue>
                      </span>
                    </div>
                  )}
                  <div className={'inline-flex items-center gap-1.5 rounded-lg bg-dash-primary-dark-blue/4 px-3 py-1 text-xs whitespace-nowrap dark:bg-white/6'}>
                    <span className={'font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
                      {MASTERNODES_HEADER_COPY.totalStakeLabel}
                    </span>
                    <span className={'font-extrabold tabular-nums dash-text-default'}>
                      {formatStakeDashLabel(totalStakeDuffs)}
                    </span>
                  </div>
                </div>
              </div>

              {isSharedTab ? (
                <SharedTab
                  walletId={walletId}
                  query={sharedQuery}
                  onQueryChange={(query) => { setSharedQuery(query); setSharedVisibleCount(MASTERNODES_PAGE_SIZE) }}
                  visibleCount={sharedVisibleCount}
                  onShowMore={() => setSharedVisibleCount(count => count + MASTERNODES_PAGE_SIZE)}
                  onOpenNode={openDetail}
                  onImport={() => setKeysOpen(true)}
                  onPrimaryAction={openParticipate}
                />
              ) : (
                <NodesTab
                  walletId={walletId}
                  query={nodeQuery}
                  onQueryChange={(query) => { setNodeQuery(query); setNodeVisibleCount(MASTERNODES_PAGE_SIZE) }}
                  visibleCount={nodeVisibleCount}
                  onShowMore={() => setNodeVisibleCount(count => count + MASTERNODES_PAGE_SIZE)}
                  onOpenNode={openDetail}
                  onImport={() => setKeysOpen(true)}
                  onPrimaryAction={openRegister}
                />
              )}
            </div>
          </>
        )}
      </div>
      {keysOpen && <ManageMasternodeKeysModal walletId={walletId} open={keysOpen} onClose={() => setKeysOpen(false)} />}
      {watchOpen && <WatchMasternodeModal walletId={walletId} open={watchOpen} onClose={() => setWatchOpen(false)} />}
      {withdrawAllOpen && (
        <WithdrawAllRewardsModal
          walletId={walletId}
          open={withdrawAllOpen}
          onClose={() => setWithdrawAllOpen(false)}
          summary={rewardsSummary}
        />
      )}
      {unmatchedOpen && unmatchedKeys.length > 0 && (
        <UnmatchedImportedKeysModal
          walletId={walletId}
          unmatchedKeys={unmatchedKeys}
          open={unmatchedOpen}
          onClose={() => setUnmatchedOpen(false)}
        />
      )}
    </div>
  )
}
