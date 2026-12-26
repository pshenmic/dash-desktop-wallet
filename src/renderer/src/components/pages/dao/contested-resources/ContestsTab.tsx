import { useDeferredValue, useMemo } from 'react'
import { Button } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import DaoFilter from '@renderer/components/pages/dao/DaoFilter'
import Alert from '@renderer/components/ui/Alert'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import SearchField from '@renderer/components/ui/SearchField'
import ShowMoreButton from '@renderer/components/ui/ShowMoreButton'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import { DAO_FILTER_COPY } from '@renderer/constants/dao'
import {
  CONTEST_LIST_SEPARATOR,
  CONTEST_SEGMENT_EMPTY,
  CONTEST_SEGMENT_LABELS,
  CONTEST_SORT_OPTIONS,
  CONTESTS_TAB_COPY,
  ENDED_CONTEST_SORT_OPTIONS,
} from '@renderer/constants/nameContests'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ContestSegment, ContestSort } from '@renderer/enums/Masternodes'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { useContestedResources } from '@renderer/hooks/useContestedResources'
import { useScrollEndSentinel } from '@renderer/hooks/useScrollEndSentinel'
import type { ContestsTabProps } from '@renderer/types/MasternodeScreens'
import { contestKey } from '@renderer/utils/contestedResources'
import { windowList } from '@renderer/utils/listWindow'
import { filterContests, sortContests } from '@renderer/utils/nameContests'
import ContestTableRow from './ContestTableRow'

export default function ContestsTab({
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
  onOpenContest,
}: ContestsTabProps): React.JSX.Element {
  const { contests, loading, err, retry } = useContestedResources(walletId)
  const appliedQuery = useDeferredValue(query)
  const { options, filtered } = useMemo(() => {
    const bySegment = Object.values(ContestSegment).map(value => ({
      value,
      contests: filterContests(contests, { query: appliedQuery, segment: value, now, network }),
    }))
    return {
      options: bySegment.map(({ value, contests }) => ({
        value,
        label: `${CONTEST_SEGMENT_LABELS[value]}${CONTEST_LIST_SEPARATOR}${contests.length}`,
      })),
      filtered: sortContests(bySegment.find(entry => entry.value === segment)?.contests ?? [], sort, segment),
    }
  }, [contests, appliedQuery, segment, now, network, sort])
  const view = windowList(filtered, visibleCount)
  const showSkeleton = (loading && contests.length === 0) || appliedQuery !== query
  const showMoreVisible = view.hasMore && !showSkeleton
  const sentinelRef = useScrollEndSentinel(showMoreVisible, onShowMore, visibleCount)
  const sortOptions = segment === ContestSegment.Ended ? ENDED_CONTEST_SORT_OPTIONS : CONTEST_SORT_OPTIONS
  const hasActiveFilter = segment !== ContestSegment.Open || sort !== ContestSort.EndingSoon
  const trimmedQuery = query.trim()

  const clearFilters = (): void => {
    onSegmentChange(ContestSegment.Open)
    onSortChange(ContestSort.EndingSoon)
  }

  const clearAll = (): void => {
    onQueryChange('')
    clearFilters()
  }

  if (err != null && contests.length === 0 && !loading) {
    return <NoResults tone={NoResultsTone.Error} noResults={err} action={<RetryButton onRetry={retry} />} />
  }

  return (
    <div className={'flex flex-col gap-5'}>
      <div className={'flex flex-wrap items-center justify-between gap-3'}>
        <SearchField
          value={query}
          onChange={onQueryChange}
          placeholder={CONTESTS_TAB_COPY.searchPlaceholder}
          ariaLabel={CONTESTS_TAB_COPY.searchLabel}
          className={'w-full min-w-0 max-w-[21.25rem]'}
        />
        <DaoFilter
          segmentOptions={options}
          segment={segment}
          defaultSegment={ContestSegment.Open}
          onSegmentChange={onSegmentChange}
          sortOptions={sortOptions}
          sort={sort}
          defaultSort={ContestSort.EndingSoon}
          onSortChange={onSortChange}
          onClear={clearFilters}
        />
      </div>

      {err != null && (
        <Alert
          tone={AlertTone.Warning}
          icon={<ExclamationIcon size={16} color={'currentColor'} />}
          title={err}
          actions={<RetryButton onRetry={retry} />}
        />
      )}

      <div className={'flex flex-col gap-4'} aria-busy={showSkeleton}>
        {showSkeleton && <ListSkeleton rows={6} rowClassName={'h-[3.875rem] rounded-xl'} className={'flex flex-col gap-2'} />}
        {!showSkeleton && filtered.length === 0 && (
          <NoResults
            noResults={trimmedQuery === '' ? CONTEST_SEGMENT_EMPTY[segment] : `${CONTESTS_TAB_COPY.noMatch} “${trimmedQuery}”`}
            action={(trimmedQuery !== '' || hasActiveFilter) ? (
              <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={clearAll}>
                {DAO_FILTER_COPY.clearAllFilters}
              </Button>
            ) : undefined}
          />
        )}
        {!showSkeleton && view.items.length > 0 && (
          <div className={'flex flex-col gap-2'}>
            {view.items.map(contest => (
              <ContestTableRow key={contestKey(contest)} contest={contest} now={now} network={network} onOpen={onOpenContest} />
            ))}
          </div>
        )}
        {showMoreVisible && <ShowMoreButton ref={sentinelRef} remaining={view.remaining} onClick={onShowMore} />}
      </div>
    </div>
  )
}
