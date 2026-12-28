import { useDeferredValue, useMemo, useRef } from 'react'
import { DateBlock } from 'dash-ui-kit/react'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import { CloseIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import { transactionsPage } from '@renderer/constants'
import { SEARCH_CLEAR_LABEL, TOOLBAR_FILTER_SEARCH_CLASS } from '@renderer/constants/listToolbar'
import { DEFAULT_TX_FILTER } from '@renderer/constants/transactionFilters'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { CHIP_ACTION, SURFACE_PANEL } from '@renderer/constants/surfaces'
import TransactionCard from './TransactionCard'
import TransactionsFilter from './TransactionsFilter'
import PageHeader from '@renderer/components/ui/PageHeader'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import NoResults from '@renderer/components/ui/NoResults'
import PartialDataNotice from '@renderer/components/ui/PartialDataNotice'
import SearchField from '@renderer/components/ui/SearchField'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { useAuth } from '@renderer/contexts/AuthContext'
import { creditsToDash } from '@renderer/utils/balance'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useIdentities } from '@renderer/hooks/useIdentities'
import { useScrollEndSentinel } from '@renderer/hooks/useScrollEndSentinel'
import { activeTxFilterChips, computeTxTotals, filterTransactions } from '@renderer/utils/transactionFilters'
import { mergeWalletTransactions, windowWalletHistory } from '@renderer/utils/walletTransactions'
import type { TransactionsListProps } from '@renderer/types/WalletTransaction'

export default function TransactionsList({
  filter,
  onFilterChange,
  onTransactionClick,
  visibleCount,
  onShowMore,
  groups,
  platform,
  platformFailed,
  loading,
  err,
}: TransactionsListProps): React.JSX.Element {
  const { filters, showMore } = transactionsPage.transactions
  const { isBalanceVisible } = useBalanceVisibility()
  const { status } = useAuth()
  const { identities } = useIdentities(status?.selectedWalletId ?? undefined)
  const appliedFilter = useDeferredValue(filter)
  const isFiltering = appliedFilter !== filter
  const coreTransactions = useMemo(() => groups.flatMap((group) => group.transactions), [groups])
  const transactions = useMemo(
    () => mergeWalletTransactions(coreTransactions, platform, identities),
    [coreTransactions, platform, identities],
  )
  const filtered = useMemo(() => filterTransactions(transactions, appliedFilter), [transactions, appliedFilter])
  const view = useMemo(() => windowWalletHistory(filtered, visibleCount), [filtered, visibleCount])
  const totals = useMemo(() => computeTxTotals(filtered), [filtered])
  const hasData = transactions.length > 0
  const showSkeleton = loading && !hasData
  const showMoreVisible = view.hasMore && !showSkeleton && !isFiltering
  const sentinelRef = useScrollEndSentinel(showMoreVisible, onShowMore, visibleCount)
  const activeFilters = activeTxFilterChips(filter)
  const searchRef = useRef<HTMLInputElement>(null)
  const changeSearch = (search: string): void => onFilterChange({ ...filter, search })

  return (
    <div className={'px-12 pb-8'}>
      <PageHeader title={PAGE_HEADERS.transactions.title} subtitle={PAGE_HEADERS.transactions.subtitle} />
      <div className={`flex flex-col gap-5 ${SURFACE_PANEL}`}>
        <div className={'flex flex-wrap items-center justify-between gap-3'}>
          <SearchField
            ref={searchRef}
            value={filter.search}
            onChange={changeSearch}
            placeholder={filters.search.placeholder}
            ariaLabel={filters.search.label}
            className={TOOLBAR_FILTER_SEARCH_CLASS}
          />
          <div className={'ml-auto flex shrink-0 flex-wrap items-center justify-end gap-3'}>
            {(hasData || activeFilters.length > 0 || filter.search !== '') && (
              <div className={'inline-flex min-h-8 flex-wrap items-center gap-3 rounded-xl bg-dash-primary-dark-blue/4 px-3 py-1.5 text-xs tabular-nums dark:bg-white/6'}>
                <span className={'inline-flex items-center gap-1.5 whitespace-nowrap'}>
                  <span className={'font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
                    {filters.totals.received}:
                  </span>
                  <span className={'font-bold text-dash-brand dark:text-dash-mint'}>
                    <SensitiveValue hidden={!isBalanceVisible} size={'compact'} tone={'accent'}>
                      +{creditsToDash(totals.receivedCredits)} Dash
                    </SensitiveValue>
                  </span>
                </span>
                <span className={'inline-flex items-center gap-1.5 whitespace-nowrap'}>
                  <span className={'font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
                    {filters.totals.sent}:
                  </span>
                  <span className={'font-bold dash-text-default'}>
                    <SensitiveValue hidden={!isBalanceVisible} size={'compact'}>
                      -{creditsToDash(totals.sentCredits)} Dash
                    </SensitiveValue>
                  </span>
                </span>
              </div>
            )}
            <TransactionsFilter active={activeFilters.length > 0} filter={filter} onChange={onFilterChange} core={coreTransactions} platform={platform} />
          </div>
        </div>
        {activeFilters.length > 0 && (
          <div aria-label={'Active transaction filters'} className={'flex flex-wrap items-center gap-2'}>
            {activeFilters.map(({ field, label }) => (
              <button
                key={field}
                type={'button'}
                onClick={() => onFilterChange({ ...filter, [field]: DEFAULT_TX_FILTER[field] })}
                aria-label={`Remove ${label}`}
                className={'flex min-w-0 max-w-full items-center gap-2 px-3 py-1.5 rounded-[.625rem] dash-block-accent-5 cursor-pointer hover:opacity-80'}
              >
                <Text size={12} weight={'medium'} color={'brand'} className={'min-w-0 break-all text-left'}>{label}</Text>
                <CloseIcon size={10} className={'shrink-0 dash-text-primary'} />
              </button>
            ))}
            <button
              type={'button'}
              onClick={() => onFilterChange({ ...DEFAULT_TX_FILTER, search: filter.search })}
              className={'px-2 py-1.5 cursor-pointer hover:opacity-80'}
            >
              <Text size={12} weight={'medium'} color={'blue-mint'}>Clear filters</Text>
            </button>
          </div>
        )}
        <div className="flex flex-col gap-5" aria-busy={showSkeleton || isFiltering}>
          <PartialDataNotice platformFailed={platformFailed} />
          {showSkeleton && <ListSkeleton rows={3} rowClassName={'h-[4.25rem] rounded-[.875rem]'} />}
          {err && <NoResults noResults={'Failed to load transactions'} />}
          {!showSkeleton && !loading && !err && !hasData && <NoResults noResults={'No transactions found'} />}
          {!loading && !isFiltering && hasData && filtered.length === 0 && (
            <NoResults
              title={filters.noMatch}
              action={filter.search.trim() !== '' && (
                <button type={'button'} className={CHIP_ACTION} onClick={() => {
                  searchRef.current?.focus()
                  changeSearch('')
                }}>
                  {SEARCH_CLEAR_LABEL}
                </button>
              )}
            />
          )}
          {!showSkeleton && view.groups.map((group) => (
            <div key={group.date?.getTime() ?? 'unknown'} className={'flex flex-col gap-[.9375rem]'}>
              {group.date ? <DateBlock timestamp={group.date} format={'dateOnly'} /> : (
                <Text size={12} weight={'medium'} color={'brand'} opacity={40}>Date unavailable</Text>
              )}
              {group.transactions.map((transaction) => (
                <div
                  key={`${transaction.kind}:${transaction.id}`}
                  onClick={() => onTransactionClick(transaction.selection)}
                  className={'cursor-pointer'}
                >
                  <TransactionCard {...transaction} />
                </div>
              ))}
            </div>
          ))}
          {showMoreVisible && (
            <button
              ref={sentinelRef}
              type={'button'}
              onClick={onShowMore}
              className={`self-center ${CHIP_ACTION} font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40`}
            >
              {showMore} · {view.remaining}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
