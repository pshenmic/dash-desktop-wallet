import { useDeferredValue, useMemo } from 'react'
import { Button } from '@renderer/components/dash-ui-kit-extended'
import DaoFilter from '@renderer/components/pages/dao/DaoFilter'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import SearchField from '@renderer/components/ui/SearchField'
import ShowMoreButton from '@renderer/components/ui/ShowMoreButton'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import { DAO_FILTER_COPY } from '@renderer/constants/dao'
import {
  ENDED_PROPOSAL_SORT_OPTIONS,
  PROPOSAL_SEGMENT_EMPTY,
  PROPOSAL_SEGMENT_LABELS,
  PROPOSAL_SORT_OPTIONS,
  PROPOSALS_TAB_COPY,
} from '@renderer/constants/governanceProposals'
import { CONTEST_LIST_SEPARATOR } from '@renderer/constants/nameContests'
import { ProposalSegment, ProposalSort } from '@renderer/enums/Masternodes'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { useGovernanceProposals } from '@renderer/hooks/useGovernanceProposals'
import { useScrollEndSentinel } from '@renderer/hooks/useScrollEndSentinel'
import type { ProposalsTabProps } from '@renderer/types/MasternodeScreens'
import { filterProposals, sortProposals } from '@renderer/utils/governanceProposals'
import { windowList } from '@renderer/utils/listWindow'
import ProposalTableRow from './ProposalTableRow'

export default function ProposalsTab({
  walletId,
  network,
  now,
  segment,
  onSegmentChange,
  query,
  onQueryChange,
  sort,
  onSortChange,
  visibleCount,
  onShowMore,
  onOpenProposal,
}: ProposalsTabProps): React.JSX.Element {
  const { proposals, loading, err, retry } = useGovernanceProposals(walletId)
  const appliedQuery = useDeferredValue(query)
  const { options, filtered } = useMemo(() => {
    const bySegment = Object.values(ProposalSegment).map(value => ({
      value,
      proposals: filterProposals(proposals, { query: appliedQuery, segment: value, now, network }),
    }))
    return {
      options: bySegment.map(({ value, proposals }) => ({
        value,
        label: `${PROPOSAL_SEGMENT_LABELS[value]}${CONTEST_LIST_SEPARATOR}${proposals.length}`,
      })),
      filtered: sortProposals(bySegment.find(entry => entry.value === segment)?.proposals ?? [], sort, segment),
    }
  }, [proposals, appliedQuery, segment, now, network, sort])
  const view = windowList(filtered, visibleCount)
  const showSkeleton = (loading && proposals.length === 0) || appliedQuery !== query
  const showMoreVisible = view.hasMore && !showSkeleton
  const sentinelRef = useScrollEndSentinel(showMoreVisible, onShowMore, visibleCount)
  const sortOptions = segment === ProposalSegment.Ended ? ENDED_PROPOSAL_SORT_OPTIONS : PROPOSAL_SORT_OPTIONS
  const hasActiveFilter = segment !== ProposalSegment.Active || sort !== ProposalSort.EndingSoon
  const trimmedQuery = query.trim()

  const clearFilters = (): void => {
    onSegmentChange(ProposalSegment.Active)
    onSortChange(ProposalSort.EndingSoon)
  }

  const clearAll = (): void => {
    onQueryChange('')
    clearFilters()
  }

  if (err != null && proposals.length === 0 && !loading) {
    return <NoResults tone={NoResultsTone.Error} noResults={err} action={<RetryButton onRetry={retry} />} />
  }

  return (
    <div className={'flex flex-col gap-5'}>
      <div className={'flex flex-wrap items-center justify-between gap-3'}>
        <SearchField
          value={query}
          onChange={onQueryChange}
          placeholder={PROPOSALS_TAB_COPY.searchPlaceholder}
          ariaLabel={PROPOSALS_TAB_COPY.searchLabel}
          className={'w-full min-w-0 max-w-[21.25rem]'}
        />
        <DaoFilter
          segmentOptions={options}
          segment={segment}
          defaultSegment={ProposalSegment.Active}
          onSegmentChange={onSegmentChange}
          sortOptions={sortOptions}
          sort={sort}
          defaultSort={ProposalSort.EndingSoon}
          onSortChange={onSortChange}
          onClear={clearFilters}
        />
      </div>

      <div className={'flex flex-col gap-4'} aria-busy={showSkeleton}>
        {showSkeleton && <ListSkeleton rows={6} rowClassName={'h-[3.875rem] rounded-xl'} className={'flex flex-col gap-2'} />}
        {!showSkeleton && filtered.length === 0 && (
          <NoResults
            noResults={trimmedQuery === '' ? PROPOSAL_SEGMENT_EMPTY[segment] : `${PROPOSALS_TAB_COPY.noMatch} “${trimmedQuery}”`}
            action={(trimmedQuery !== '' || hasActiveFilter) ? (
              <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={clearAll}>
                {DAO_FILTER_COPY.clearAllFilters}
              </Button>
            ) : undefined}
          />
        )}
        {!showSkeleton && view.items.length > 0 && (
          <div className={'flex flex-col gap-2'}>
            {view.items.map(proposal => (
              <ProposalTableRow key={proposal.hash} proposal={proposal} now={now} network={network} onOpen={onOpenProposal} />
            ))}
          </div>
        )}
        {showMoreVisible && <ShowMoreButton ref={sentinelRef} remaining={view.remaining} onClick={onShowMore} />}
      </div>
    </div>
  )
}
