import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Button, CloseIcon, SearchIcon } from '@renderer/components/dash-ui-kit-extended'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import ShowMoreButton from '@renderer/components/ui/ShowMoreButton'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import {
  MASTERNODE_CARDS_GRID,
  MASTERNODE_LIST_COPY,
  NODE_TABLE_COLUMNS,
} from '@renderer/constants/masternodeNodes'
import { MASTERNODE_TABLE_GRID } from '@renderer/constants/masternodes'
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
import type { SharedTabProps } from '@renderer/types/SharedRegistration'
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
}: SharedTabProps): React.JSX.Element {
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
    () => filterNodes(sharedNodes, appliedQuery, segment, walletAddresses, typeFilter),
    [sharedNodes, appliedQuery, segment, walletAddresses, typeFilter],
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
      : <ListSkeleton rows={4} rowClassName={'h-[3.25rem] rounded-xl'} />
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
          <NodeCard key={node.proTxHash} node={node} labelsByAddress={labelsByAddress} walletAddresses={walletAddresses} now={now} onOpen={onOpenNode} />
        ))}
      </div>
    )
  } else {
    body = (
      <div className={'overflow-x-auto'}>
        <div className={'min-w-[35.5rem]'}>
          <div className={`${MASTERNODE_TABLE_GRID} px-3 pb-2 text-[0.625rem] font-medium text-dash-primary-dark-blue/48 dark:text-white/48`}>
            {NODE_TABLE_COLUMNS.map((label, index) => (
              <span key={label} className={index >= 2 ? 'text-right' : undefined}>{label}</span>
            ))}
          </div>
          <div className={'flex flex-col gap-2'}>
            {view.items.map(node => (
              <NodeTableRow key={node.proTxHash} node={node} labelsByAddress={labelsByAddress} walletAddresses={walletAddresses} now={now} onOpen={onOpenNode} />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={'flex flex-col gap-5'}>
      <div className={'flex flex-wrap items-center justify-between gap-3'}>
        <div className={'flex h-8 min-w-0 flex-1 max-w-[21.25rem] items-center gap-2 rounded-xl bg-dash-primary-dark-blue/4 px-3 focus-within:ring-1 focus-within:ring-dash-brand/40 dark:bg-white/6 dark:focus-within:ring-dash-mint/40'}>
          <input
            type={'text'}
            value={query}
            onChange={event => onQueryChange(event.target.value)}
            placeholder={MASTERNODE_LIST_COPY.searchPlaceholder}
            aria-label={SHARED_TAB_COPY.searchLabel}
            className={'min-w-0 flex-1 bg-transparent text-xs font-medium outline-none dash-text-default placeholder:text-dash-primary-dark-blue/48 dark:placeholder:text-white/48'}
          />
          {query !== '' && (
            <button
              type={'button'}
              aria-label={MASTERNODE_LIST_COPY.clearSearchLabel}
              onClick={() => onQueryChange('')}
              className={'flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-dash-primary-dark-blue/48 hover:text-dash-primary-dark-blue dark:text-white/48 dark:hover:text-white'}
            >
              <CloseIcon size={9} color={'currentColor'} />
            </button>
          )}
          <SearchIcon size={16} color={'currentColor'} className={'shrink-0 text-dash-primary-dark-blue/48 dark:text-white/48'} />
        </div>

        <div className={'flex shrink-0 items-center gap-3'}>
          <MasternodesFilter
            nodes={sharedNodes}
            query={appliedQuery}
            segment={segment}
            typeFilter={typeFilter}
            walletAddresses={walletAddresses}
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
