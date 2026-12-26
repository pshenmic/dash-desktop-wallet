import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Button } from '@renderer/components/dash-ui-kit-extended'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import SearchField from '@renderer/components/ui/SearchField'
import ShowMoreButton from '@renderer/components/ui/ShowMoreButton'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import {
  MASTERNODE_CARDS_GRID,
  MASTERNODE_LIST_COPY,
} from '@renderer/constants/masternodeNodes'
import { SHARED_TAB_COPY } from '@renderer/constants/sharedRegistration'
import { useConnectionModeContext } from '@renderer/contexts/ConnectionModeContext'
import { MasternodesTab, MasternodeViewMode, NodeSegment } from '@renderer/enums/Masternodes'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { refreshMasternodes, useMasternodes } from '@renderer/hooks/useMasternodes'
import { useMasternodeViewMode } from '@renderer/hooks/useMasternodeViewMode'
import { useNow } from '@renderer/hooks/useNow'
import { useReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import { useScrollEndSentinel } from '@renderer/hooks/useScrollEndSentinel'
import type { MasternodeTypeFilter } from '@renderer/types/MasternodeNodes'
import type { MasternodesSharedTabProps } from '@renderer/types/MasternodeStats'
import { windowList } from '@renderer/utils/listWindow'
import { emptySharedNodesDescription, filterNodes, sharedMasternodes } from '@renderer/utils/masternodeNodes'
import MasternodesEmptyState from '../nodes/MasternodesEmptyState'
import MasternodesFilter from '../nodes/MasternodesFilter'
import MasternodeViewSwitch from '../nodes/MasternodeViewSwitch'
import NodeCard from '../nodes/NodeCard'
import NodeTableRow from '../nodes/NodeTableRow'

export default function SharedTab({
  walletId,
  query,
  onQueryChange,
  visibleCount,
  onShowMore,
  onOpenNode,
  onImport,
  onPrimaryAction,
  onRemoveImportedKeys,
}: MasternodesSharedTabProps): React.JSX.Element {
  const { desired } = useConnectionModeContext()
  const { nodes, discovered, loading, err } = useMasternodes(walletId)
  const [viewMode, setViewMode] = useMasternodeViewMode()
  const [segment, setSegment] = useState<NodeSegment>(NodeSegment.All)
  const [typeFilter, setTypeFilter] = useState<MasternodeTypeFilter>('all')
  const now = useNow()
  const walletAddresses = useWalletAddressSet(walletId)
  const { labelsByAddress } = useReceiveRequests(walletId)
  const appliedQuery = useDeferredValue(query)
  const sharedNodes = useMemo(() => sharedMasternodes(nodes), [nodes])
  const filtered = useMemo(
    () => filterNodes(sharedNodes, appliedQuery, segment, typeFilter),
    [sharedNodes, appliedQuery, segment, typeFilter],
  )
  const view = useMemo(() => windowList(filtered, visibleCount), [filtered, visibleCount])
  const hasNodes = sharedNodes.length > 0
  const showSkeleton = loading && !discovered && !hasNodes
  const sentinelRef = useScrollEndSentinel(view.hasMore && !showSkeleton, onShowMore, visibleCount)

  useEffect(() => {
    setSegment(NodeSegment.All)
    setTypeFilter('all')
  }, [walletId])

  const clearFilters = (): void => {
    setSegment(NodeSegment.All)
    setTypeFilter('all')
  }

  const clearAll = (): void => {
    onQueryChange('')
    clearFilters()
  }

  let body: React.JSX.Element
  if (showSkeleton) {
    body = viewMode === MasternodeViewMode.Cards
      ? <ListSkeleton rows={4} className={MASTERNODE_CARDS_GRID} rowClassName={'h-[10.5rem] rounded-[1.25rem]'} />
      : <ListSkeleton rows={4} rowClassName={'h-[3.875rem] rounded-xl'} />
  } else if (err && !hasNodes) {
    body = (
      <NoResults
        tone={NoResultsTone.Error}
        noResults={err}
        action={<RetryButton onRetry={() => refreshMasternodes(walletId)} />}
      />
    )
  } else if (!hasNodes) {
    body = (
      <MasternodesEmptyState
        tab={MasternodesTab.Shared}
        description={emptySharedNodesDescription(desired, discovered)}
        onImport={onImport}
        onPrimaryAction={onPrimaryAction}
      />
    )
  } else if (filtered.length === 0) {
    body = (
      <NoResults
        noResults={MASTERNODE_LIST_COPY.noMatch}
        action={
          <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={clearAll}>
            {MASTERNODE_LIST_COPY.clearAllFilters}
          </Button>
        }
      />
    )
  } else if (viewMode === MasternodeViewMode.Cards) {
    body = (
      <div className={MASTERNODE_CARDS_GRID}>
        {view.items.map(node => (
          <NodeCard key={node.proTxHash} node={node} labelsByAddress={labelsByAddress} walletAddresses={walletAddresses} now={now} onOpen={onOpenNode} onRemoveImportedKeys={onRemoveImportedKeys} />
        ))}
      </div>
    )
  } else {
    body = (
      <div className={'flex flex-col gap-2'}>
        {view.items.map(node => (
          <NodeTableRow key={node.proTxHash} node={node} labelsByAddress={labelsByAddress} walletAddresses={walletAddresses} now={now} onOpen={onOpenNode} onRemoveImportedKeys={onRemoveImportedKeys} />
        ))}
      </div>
    )
  }

  return (
    <div className={'flex flex-col gap-5'}>
      <div className={'flex flex-wrap items-center justify-between gap-3'}>
        <SearchField
          value={query}
          onChange={onQueryChange}
          placeholder={MASTERNODE_LIST_COPY.searchPlaceholder}
          ariaLabel={SHARED_TAB_COPY.searchLabel}
          className={'flex-1 max-w-[21.25rem]'}
        />

        <div className={'flex shrink-0 items-center gap-3'}>
          <MasternodesFilter
            nodes={sharedNodes}
            query={appliedQuery}
            segment={segment}
            typeFilter={typeFilter}
            onSegmentChange={setSegment}
            onTypeFilterChange={setTypeFilter}
            onClear={clearFilters}
          />
          <MasternodeViewSwitch value={viewMode} onChange={setViewMode} />
        </div>
      </div>

      {body}
      {view.hasMore && <ShowMoreButton ref={sentinelRef} remaining={view.remaining} onClick={onShowMore} />}
    </div>
  )
}
