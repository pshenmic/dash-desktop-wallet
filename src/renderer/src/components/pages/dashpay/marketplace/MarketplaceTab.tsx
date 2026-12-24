import { useEffect, useMemo, useState } from 'react'
import type { MarketplaceNameDto, MarketplaceView } from '@renderer/api/types'
import { Button, Text } from '@renderer/components/dash-ui-kit-extended'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import SearchField from '@renderer/components/ui/SearchField'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  MARKETPLACE_COPY,
  MARKETPLACE_GRID_CLASS,
  MARKETPLACE_ROW_BUTTON_CLASS,
  MARKETPLACE_SEARCH_DEBOUNCE_MS,
  MARKETPLACE_TILE_CLASS,
  MARKETPLACE_VIEW_OPTIONS,
} from '@renderer/constants/dashPayMarketplace'
import { DPNS_NAME_SUFFIX } from '@renderer/constants/dpns'
import { TOOLBAR_SEARCH_CLASS } from '@renderer/constants/listToolbar'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { SegmentedControlAppearance } from '@renderer/enums/SegmentedControlAppearance'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useDashPayUsernames } from '@renderer/hooks/useDashPayUsernames'
import { useFiat } from '@renderer/hooks/useFiat'
import { useUsernameMarketplaceBrowse } from '@renderer/hooks/useUsernameMarketplace'
import type {
  MarketplaceCardProps,
  MarketplaceOwnedCandidate,
  MarketplaceTabProps,
} from '@renderer/types/DashPayMarketplace'
import { creditsToDash, creditsToDuffs } from '@renderer/utils/balance'
import { sortAndFilterMarketplace } from '@renderer/utils/dashPayMarketplace'
import MarketplaceDetailModal from './MarketplaceDetailModal'
import SellUsernameModal from './SellUsernameModal'

function MarketplaceCard({ item, isOwned, onSelect }: MarketplaceCardProps): React.JSX.Element {
  const fiat = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible

  return (
    <button
      type={'button'}
      className={MARKETPLACE_ROW_BUTTON_CLASS}
      onClick={() => onSelect(item)}
    >
      <span aria-hidden={'true'} className={MARKETPLACE_TILE_CLASS}>
        <Text reset size={14} weight={'bold'} className={'uppercase text-inherit!'}>
          {item.label.charAt(0)}
        </Text>
      </span>
      <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
        <div className={'flex min-w-0 items-center gap-1.5'}>
          <Text reset size={14} weight={'medium'} color={'brand'} className={'min-w-0 truncate'}>
            {item.label}<span className={'opacity-50'}>{DPNS_NAME_SUFFIX}</span>
          </Text>
          {isOwned && <CustomBadge text={MARKETPLACE_COPY.yours} className={'shrink-0'} />}
        </div>
        <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'truncate'}>
          {item.priceCredits != null ? MARKETPLACE_COPY.forSale : MARKETPLACE_COPY.notListed}
        </Text>
      </div>
      {item.priceCredits != null && (
        <div className={'flex shrink-0 flex-col items-end gap-0.5'}>
          <SensitiveValue hidden={hidden} size={'subtext'}>
            <Text reset size={14} weight={'bold'} color={'brand'} className={'tabular-nums'}>
              {`${creditsToDash(item.priceCredits)} ${DASH_UNIT}`}
            </Text>
          </SensitiveValue>
          {fiat.rateReady && (
            <SensitiveValue hidden={hidden} size={'subtext'}>
              <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                {fiat.format(creditsToDuffs(item.priceCredits))}
              </Text>
            </SensitiveValue>
          )}
        </div>
      )}
    </button>
  )
}

export default function MarketplaceTab({
  walletId,
  activeIdentity,
  identities,
}: MarketplaceTabProps): React.JSX.Element {
  const [prefixInput, setPrefixInput] = useState('')
  const [debouncedPrefix, setDebouncedPrefix] = useState('')
  const [view, setView] = useState<MarketplaceView>('forSale')
  const [selected, setSelected] = useState<MarketplaceNameDto | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [sellOpen, setSellOpen] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPrefix(prefixInput.trim())
    }, MARKETPLACE_SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [prefixInput])

  const {
    items,
    nextCursor,
    scannedCount,
    loading,
    loadingMore,
    err,
    retry,
    loadMore,
    patchItem,
  } = useUsernameMarketplaceBrowse(walletId, debouncedPrefix)
  const { usernames } = useDashPayUsernames(walletId)

  const ownedIdSet = useMemo(() => new Set(identities.map(entry => entry.identifier)), [identities])

  const visibleItems = useMemo(
    () => sortAndFilterMarketplace(items, debouncedPrefix.length > 0 ? 'all' : view),
    [items, view, debouncedPrefix],
  )

  const ownedCandidates = useMemo<MarketplaceOwnedCandidate[]>(() => {
    const byId = new Map<string, MarketplaceOwnedCandidate>()
    for (const entry of items) {
      if (!ownedIdSet.has(entry.ownerId)) continue
      byId.set(entry.documentId, {
        documentId: entry.documentId,
        label: entry.label,
        normalizedLabel: entry.normalizedLabel,
        fullName: entry.fullName,
        ownerId: entry.ownerId,
        priceCredits: entry.priceCredits,
      })
    }
    for (const entry of usernames) {
      if (entry.status !== 'registered' || entry.documentId == null) continue
      if (byId.has(entry.documentId)) continue
      byId.set(entry.documentId, {
        documentId: entry.documentId,
        label: entry.label,
        normalizedLabel: entry.normalizedLabel,
        fullName: `${entry.label}${DPNS_NAME_SUFFIX}`,
        ownerId: entry.identifier,
        priceCredits: null,
      })
    }
    return [...byId.values()].sort((a, b) => a.normalizedLabel.localeCompare(b.normalizedLabel))
  }, [items, ownedIdSet, usernames])

  const handleUpdated = (updated: MarketplaceNameDto): void => {
    patchItem(updated)
    setSelected(prev => prev?.documentId === updated.documentId ? updated : prev)
  }

  let body: React.JSX.Element
  if (loading && items.length === 0) {
    body = <ListSkeleton rows={4} rowClassName={'h-16 rounded-[.875rem]'} />
  } else if (err != null && items.length === 0) {
    body = (
      <NoResults
        tone={NoResultsTone.Error}
        noResults={MARKETPLACE_COPY.loadFailed}
        description={err}
        action={<RetryButton onRetry={retry} />}
      />
    )
  } else if (visibleItems.length === 0) {
    body = view === 'forSale' && debouncedPrefix.length === 0 ? (
      <NoResults
        noResults={MARKETPLACE_COPY.emptyForSale}
        description={MARKETPLACE_COPY.emptyForSaleHint}
        action={
          <Button type={'button'} size={'compact'} colorScheme={'lightBlue-mint'} onClick={() => setView('all')}>
            {MARKETPLACE_COPY.showAll}
          </Button>
        }
      />
    ) : (
      <NoResults noResults={MARKETPLACE_COPY.emptyAll} />
    )
  } else {
    body = (
      <>
        <div className={MARKETPLACE_GRID_CLASS}>
          {visibleItems.map(item => (
            <MarketplaceCard
              key={item.documentId}
              item={item}
              isOwned={ownedIdSet.has(item.ownerId)}
              onSelect={(entry) => {
                setSelected(entry)
                setDetailOpen(true)
              }}
            />
          ))}
        </div>
        {nextCursor != null && (
          <div className={'flex items-center justify-between gap-3 pt-1'}>
            <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
              {`${MARKETPLACE_COPY.scannedPrefix} ${scannedCount} ${MARKETPLACE_COPY.namesSuffix}`}
            </Text>
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'lightBlue-mint'}
              disabled={loadingMore}
              onClick={loadMore}
            >
              {MARKETPLACE_COPY.loadMore}
            </Button>
          </div>
        )}
      </>
    )
  }

  return (
    <div className={'flex flex-col gap-4'}>
      <div className={'flex flex-wrap items-center gap-3'}>
        <SearchField
          value={prefixInput}
          onChange={setPrefixInput}
          placeholder={MARKETPLACE_COPY.searchPlaceholder}
          ariaLabel={MARKETPLACE_COPY.searchPlaceholder}
          className={`flex-1 min-w-48 ${TOOLBAR_SEARCH_CLASS}`}
        />
        {debouncedPrefix.length === 0 && (
          <SegmentedControl
            appearance={SegmentedControlAppearance.Pill}
            ariaLabel={MARKETPLACE_COPY.forSale}
            options={MARKETPLACE_VIEW_OPTIONS}
            value={view}
            onChange={setView}
          />
        )}
        {ownedCandidates.length > 0 && (
          <Button
            type={'button'}
            size={'compact'}
            colorScheme={'primary'}
            onClick={() => setSellOpen(true)}
          >
            {MARKETPLACE_COPY.sell}
          </Button>
        )}
      </div>

      {body}

      <MarketplaceDetailModal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        walletId={walletId}
        item={selected}
        activeIdentity={activeIdentity}
        identities={identities}
        onUpdated={handleUpdated}
      />

      <SellUsernameModal
        open={sellOpen}
        onClose={() => setSellOpen(false)}
        walletId={walletId}
        identities={identities}
        activeIdentity={activeIdentity}
        ownedNames={ownedCandidates}
        onUpdated={handleUpdated}
      />
    </div>
  )
}
