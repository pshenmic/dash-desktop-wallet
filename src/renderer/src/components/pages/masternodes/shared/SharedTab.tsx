import { useDeferredValue, useMemo, useState } from 'react'
import { Button, InfoCircleIcon, PlusIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import SearchField from '@renderer/components/ui/SearchField'
import ShowMoreButton from '@renderer/components/ui/ShowMoreButton'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import {
  MASTERNODE_CARDS_GRID,
  NODE_TABLE_COLUMNS,
  NODES_TAB_COPY,
} from '@renderer/constants/masternodeNodes'
import { MASTERNODE_TABLE_GRID } from '@renderer/constants/masternodes'
import { SECTION_TABLE_HEADER, SECTION_TABLE_WRAPPER } from '@renderer/constants/sectionTable'
import { SHARED_TAB_COPY } from '@renderer/constants/sharedRegistration'
import { useConnectionModeContext } from '@renderer/contexts/ConnectionModeContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { MasternodeViewMode, SharedRegistrationStage } from '@renderer/enums/Masternodes'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { refreshMasternodes, useMasternodes, usePendingSharedRegistrations } from '@renderer/hooks/useMasternodes'
import { useMasternodeViewMode } from '@renderer/hooks/useMasternodeViewMode'
import { useNow } from '@renderer/hooks/useNow'
import { useReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import { useScrollEndSentinel } from '@renderer/hooks/useScrollEndSentinel'
import type { SharedTabProps } from '@renderer/types/SharedRegistration'
import { windowList } from '@renderer/utils/listWindow'
import { filterNodes, sharedMasternodes } from '@renderer/utils/masternodeNodes'
import { dismissPendingSharedRegistration } from '@renderer/utils/pendingSharedRegistrations'
import MasternodeViewSwitch from '../nodes/MasternodeViewSwitch'
import NodeCard from '../nodes/NodeCard'
import NodeTableRow from '../nodes/NodeTableRow'
import AddSharedMasternodeModal from './AddSharedMasternodeModal'
import PendingSharedRegistrationCard from './PendingSharedRegistrationCard'

export default function SharedTab({
  walletId,
  query,
  onQueryChange,
  visibleCount,
  onShowMore,
  onOpenNode,
  onRegister,
  onImportKeys,
  onContinueSigning,
}: SharedTabProps): React.JSX.Element {
  const { desired, setDesired } = useConnectionModeContext()
  const { nodes, discovered, loading, err } = useMasternodes(walletId)
  const pendingRegistrations = usePendingSharedRegistrations(walletId)
  const [viewMode, setViewMode] = useMasternodeViewMode()
  const now = useNow()
  const walletAddresses = useWalletAddressSet(walletId)
  const { labelsByAddress } = useReceiveRequests(walletId)
  const [addOpen, setAddOpen] = useState(false)
  const appliedQuery = useDeferredValue(query)
  const sharedNodes = useMemo(() => sharedMasternodes(nodes), [nodes])
  const filtered = useMemo(() => filterNodes(sharedNodes, appliedQuery, undefined, walletAddresses), [sharedNodes, appliedQuery, walletAddresses])
  const view = useMemo(() => windowList(filtered, visibleCount), [filtered, visibleCount])
  const hasNodes = sharedNodes.length > 0
  const hasPending = pendingRegistrations.length > 0
  const showSkeleton = loading && !discovered && !hasNodes && !hasPending
  const sentinelRef = useScrollEndSentinel(view.hasMore && !showSkeleton, onShowMore, visibleCount)

  const actionButtons = (
    <Button
      type={'button'}
      size={'compact'}
      colorScheme={'primary'}
      onClick={() => setAddOpen(true)}
      className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
    >
      <PlusIcon size={12} color={'currentColor'} />
      {SHARED_TAB_COPY.addSharedButton}
    </Button>
  )

  const pendingSection = hasPending ? (
    <div className={'flex flex-col gap-2.5'}>
      <div className={'flex flex-wrap items-center justify-between gap-2'}>
        <Text size={12} weight={'bold'} color={'brand'} opacity={60}>
          {SHARED_TAB_COPY.pendingSectionTitle}
        </Text>
        {!hasNodes && actionButtons}
      </div>
      <div className={MASTERNODE_CARDS_GRID}>
        {pendingRegistrations.map(entry => (
          <PendingSharedRegistrationCard
            key={entry.consentHash}
            entry={entry}
            labelsByAddress={labelsByAddress}
            walletAddresses={walletAddresses}
            onContinueSigning={onContinueSigning}
            onDismiss={hash => dismissPendingSharedRegistration(walletId, hash)}
          />
        ))}
      </div>
      {!hasNodes && desired === 'rpc' && (
        <Alert
          tone={AlertTone.Info}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={SHARED_TAB_COPY.rpcPendingHintTitle}
          description={SHARED_TAB_COPY.rpcPendingHintDescription}
          actions={(
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'lightBlue-mint'}
              onClick={() => setDesired('p2p')}
              className={'rounded-[.75rem]'}
            >
              {NODES_TAB_COPY.switchToP2P}
            </Button>
          )}
        />
      )}
    </div>
  ) : null

  let body: React.JSX.Element | null
  if (showSkeleton) {
    body = viewMode === MasternodeViewMode.Cards
      ? <ListSkeleton rows={4} className={MASTERNODE_CARDS_GRID} rowClassName={'h-[14.5rem] rounded-[.9375rem]'} />
      : <ListSkeleton rows={4} rowClassName={'h-[3.625rem] rounded-[.875rem]'} />
  } else if (err && !hasNodes) {
    body = (
      <NoResults
        tone={NoResultsTone.Error}
        noResults={err}
        action={<RetryButton onRetry={() => refreshMasternodes(walletId)} />}
      />
    )
  } else if (!hasNodes && !hasPending) {
    const emptyDesc = desired === 'p2p' && !discovered
      ? NODES_TAB_COPY.p2pSyncing
      : desired === 'rpc'
        ? SHARED_TAB_COPY.rpcEmptyDescription
        : SHARED_TAB_COPY.emptyDescription
    body = (
      <NoResults
        title={SHARED_TAB_COPY.emptyTitle}
        description={emptyDesc}
        action={(
          <div className={'flex flex-wrap items-center justify-center gap-2'}>
            {actionButtons}
            {desired === 'rpc' && (
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'lightBlue-mint'}
                onClick={() => setDesired('p2p')}
                className={'rounded-[.75rem]'}
              >
                {NODES_TAB_COPY.switchToP2P}
              </Button>
            )}
          </div>
        )}
      />
    )
  } else if (!hasNodes) {
    body = null
  } else {
    body = (
      <div className={'flex flex-col gap-4'}>
        <div className={'flex flex-wrap items-center justify-between gap-3'}>
          <SearchField
            value={query}
            onChange={onQueryChange}
            placeholder={SHARED_TAB_COPY.searchPlaceholder}
            ariaLabel={SHARED_TAB_COPY.searchLabel}
            className={'flex-1 min-w-[14rem] max-w-[22rem]'}
          />
          <MasternodeViewSwitch value={viewMode} onChange={setViewMode} />
        </div>
        {filtered.length === 0 ? (
          <NoResults
            noResults={`${SHARED_TAB_COPY.noMatch} “${appliedQuery.trim()}”`}
            action={<Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={() => onQueryChange('')}>{SHARED_TAB_COPY.clearSearch}</Button>}
          />
        ) : viewMode === MasternodeViewMode.Cards ? (
          <div className={MASTERNODE_CARDS_GRID}>
            {view.items.map(node => (
              <NodeCard key={node.proTxHash} node={node} labelsByAddress={labelsByAddress} walletAddresses={walletAddresses} now={now} onOpen={onOpenNode} />
            ))}
          </div>
        ) : (
          <div className={SECTION_TABLE_WRAPPER}>
            <div className={'w-full'}>
              <div className={`${SECTION_TABLE_HEADER} ${MASTERNODE_TABLE_GRID}`}>
                {NODE_TABLE_COLUMNS.map(label => (
                  <Text key={label} size={12} weight={'normal'} color={'brand'} opacity={50}>{label}</Text>
                ))}
              </div>
              {view.items.map(node => (
                <NodeTableRow key={node.proTxHash} node={node} labelsByAddress={labelsByAddress} walletAddresses={walletAddresses} now={now} onOpen={onOpenNode} />
              ))}
            </div>
          </div>
        )}
        {view.hasMore && <ShowMoreButton ref={sentinelRef} remaining={view.remaining} onClick={onShowMore} />}
      </div>
    )
  }

  return (
    <div className={'flex flex-col gap-4 pt-2'}>
      {pendingSection}
      {body}
      {addOpen && (
        <AddSharedMasternodeModal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          onSelectParticipate={onRegister}
          onSelectSign={() => onContinueSigning(SharedRegistrationStage.Consent)}
          onSelectImport={onImportKeys}
        />
      )}
    </div>
  )
}
