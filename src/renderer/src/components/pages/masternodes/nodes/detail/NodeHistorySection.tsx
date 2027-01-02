import { useMemo, useState } from 'react'
import { ExternalLinkIcon, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import { TransactionsIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import CopyButton from '@renderer/components/ui/CopyButton'
import DashBigNumber from '@renderer/components/ui/DashBigNumber'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import ShowMoreButton from '@renderer/components/ui/ShowMoreButton'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import { ADDRESS_ROW_EXPLORER_LABEL, ADDRESS_ROW_ICON_BUTTON_CLASS } from '@renderer/constants/addressRow'
import { DASH_UNIT } from '@renderer/constants/balance'
import { ANALYTICS_PLACEHOLDER } from '@renderer/constants/dashboardAnalytics'
import { LIST_ROW_CLASS } from '@renderer/constants/listToolbar'
import { NODE_HISTORY_COPY, NODE_HISTORY_PAGE_SIZE } from '@renderer/constants/masternodeDetail'
import { MASTERNODE_LIST_COPY, MASTERNODE_META_SEPARATOR } from '@renderer/constants/masternodeNodes'
import { UNIX_SECOND_MS } from '@renderer/constants/masternodes'
import { ICON_CHIP, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { SegmentedControlAppearance } from '@renderer/enums/SegmentedControlAppearance'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useScrollEndSentinel } from '@renderer/hooks/useScrollEndSentinel'
import type { NodeHistoryFilter, NodeHistorySectionProps } from '@renderer/types/MasternodeDetail'
import { davToDash } from '@renderer/utils/balance'
import { formatTimestamp } from '@renderer/utils/date'
import { openExternal, transactionUrl } from '@renderer/utils/explorer'
import { windowList } from '@renderer/utils/listWindow'
import {
  combineNodeHistoryItems,
  filterNodeHistoryItems,
  nodeHistoryBadgeClass,
  nodeHistoryFilterOptions,
} from '@renderer/utils/masternodeDetail'
import { formatBlockHeight } from '@renderer/utils/masternodeNodes'

export default function NodeHistorySection({ history, loading, network }: NodeHistorySectionProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible
  const [filter, setFilter] = useState<NodeHistoryFilter>('all')
  const [visibleCount, setVisibleCount] = useState(NODE_HISTORY_PAGE_SIZE)

  const combined = useMemo(() => combineNodeHistoryItems(history), [history])
  const filterOptions = useMemo(() => nodeHistoryFilterOptions(combined), [combined])
  const filteredItems = useMemo(() => filterNodeHistoryItems(combined, filter), [combined, filter])
  const view = useMemo(() => windowList(filteredItems, visibleCount), [filteredItems, visibleCount])
  const showMore = (): void => setVisibleCount(count => count + NODE_HISTORY_PAGE_SIZE)
  const showMoreVisible = history !== null && view.hasMore
  const sentinelRef = useScrollEndSentinel(showMoreVisible, showMore, visibleCount)

  const changeFilter = (next: NodeHistoryFilter): void => {
    setFilter(next)
    setVisibleCount(NODE_HISTORY_PAGE_SIZE)
  }

  const emptyMessage = filter === 'payouts'
    ? NODE_HISTORY_COPY.emptyPayouts
    : filter === 'lifecycle'
      ? NODE_HISTORY_COPY.emptyLifecycle
      : NODE_HISTORY_COPY.emptyAll

  return (
    <section className={`flex min-w-0 flex-col gap-3 ${SURFACE_PANEL}`}>
      <header className={'flex flex-wrap items-center justify-between gap-3 px-1'}>
        <div className={'flex items-center gap-2.5'}>
          <span className={ICON_CHIP} aria-hidden={'true'}>
            <TransactionsIcon size={14} color={'currentColor'} />
          </span>
          <DashboardHeading>{NODE_HISTORY_COPY.title}</DashboardHeading>
        </div>
        {history !== null && (
          <SegmentedControl
            options={filterOptions}
            value={filter}
            onChange={changeFilter}
            appearance={SegmentedControlAppearance.Boxed}
            ariaLabel={NODE_HISTORY_COPY.filterAriaLabel}
          />
        )}
      </header>

      {loading && history === null ? (
        <ListSkeleton rows={4} rowClassName={'h-16 rounded-xl'} />
      ) : history === null ? (
        <div className={`${ANALYTICS_PLACEHOLDER} py-8`}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {NODE_HISTORY_COPY.historyUnavailable}
          </Text>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className={`${ANALYTICS_PLACEHOLDER} py-8`}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {emptyMessage}
          </Text>
        </div>
      ) : (
        <div className={'flex flex-col gap-1.5'}>
          {view.items.map((item) => {
            const date = item.time > 0 ? new Date(item.time * UNIX_SECOND_MS) : null
            const meta = [
              date != null ? formatTimestamp(date) : null,
              item.blockHeight > 0 ? formatBlockHeight(item.blockHeight) : null,
            ].filter(Boolean).join(MASTERNODE_META_SEPARATOR)
            const badgeClass = nodeHistoryBadgeClass(item)

            return (
              <div key={`${item.kind}:${item.txid}:${item.blockHeight}`} className={`flex flex-col gap-2 ${LIST_ROW_CLASS}`}>
                <div className={'flex min-w-0 flex-wrap items-center justify-between gap-2'}>
                  <div className={'flex min-w-0 flex-wrap items-center gap-2'}>
                    <span className={`inline-flex shrink-0 items-center rounded-lg px-2 py-0.5 text-[0.625rem] font-semibold leading-[1.3] whitespace-nowrap ${badgeClass}`}>
                      {item.badgeLabel}
                    </span>
                    {meta !== '' && (
                      <Text size={14} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                        {meta}
                      </Text>
                    )}
                  </div>
                  {item.kind === 'payout' && (
                    <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums text-[#2d8a2d]! dark:text-dash-mint!'}>
                      <SensitiveValue hidden={hidden} size={'compact'} label={NODE_HISTORY_COPY.amountHiddenLabel}>
                        +<DashBigNumber>{davToDash(item.amountDuffs)}</DashBigNumber>
                        <span className={'font-medium'}> {DASH_UNIT}</span>
                      </SensitiveValue>
                    </Text>
                  )}
                </div>

                <div className={'flex min-w-0 items-center gap-2'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={40} className={'shrink-0 uppercase'}>
                    {NODE_HISTORY_COPY.txidLabel}
                  </Text>
                  <HighlightedIdentifier className={'min-w-0 flex-1 text-xs! leading-4! [&>div]:leading-4! font-medium! break-all'}>
                    {item.txid}
                  </HighlightedIdentifier>
                  <CopyButton
                    text={item.txid}
                    label={NODE_HISTORY_COPY.copyTxid}
                    className={MASTERNODE_LIST_COPY.copyButtonClass}
                  />
                  {network != null && (
                    <button
                      type={'button'}
                      onClick={() => openExternal(transactionUrl(item.txid, network))}
                      title={ADDRESS_ROW_EXPLORER_LABEL}
                      aria-label={`${ADDRESS_ROW_EXPLORER_LABEL} (${item.txid})`}
                      className={ADDRESS_ROW_ICON_BUTTON_CLASS}
                    >
                      <ExternalLinkIcon size={10} color={'currentColor'} className={'dash-text-default opacity-50'} />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {showMoreVisible && (
        <ShowMoreButton ref={sentinelRef} remaining={view.remaining} onClick={showMore} />
      )}
    </section>
  )
}
