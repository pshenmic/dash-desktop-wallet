import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import PageTabs from '@renderer/components/ui/PageTabs'
import SearchField from '@renderer/components/ui/SearchField'
import { addressesPage, ADDRESSES_SEARCH_COPY } from '@renderer/constants'
import { SEARCH_CLEAR_LABEL, TOOLBAR_SEARCH_CLASS } from '@renderer/constants/listToolbar'
import { CHIP_ACTION, SURFACE_PANEL } from '@renderer/constants/surfaces'
import AddressCard from './AddressCard'
import PlatformAddressCard from './PlatformAddressCard'
import ShieldedAddressTab from './ShieldedAddressTab'
import PlatformUnlockTab from './PlatformUnlockTab'
import AddAddressSection from './AddAddressSection'
import SyncGateNotice from '@renderer/components/ui/SyncGateNotice'
import { toast } from '@renderer/components/ui/Toast'
import { ADDRESS_LOCK_TOGGLE_FAILED } from '@renderer/constants/addressRow'
import { refreshAddresses, useAdresses } from '@renderer/hooks/useAdresses'
import { refreshPlatformAddresses, usePlatformAddresses } from '@renderer/hooks/usePlatformAddresses'
import { useReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import { useAuth } from '@renderer/contexts/AuthContext'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import type { AddressTabContentProps } from '@renderer/types/Addresses'
import type { AddressListProps } from '@renderer/types/ExportKey'
import { API } from '@renderer/api'
import { WalletAddressDto } from '@renderer/api/types'
import { toggleWalletAddressLock } from '@renderer/utils/addressLock'
import { matchesAddressQuery, resolveAddressLabel } from '@renderer/utils/addressLabels'

function TabContent<T>({
  items,
  visibleItems,
  query,
  onQueryChange,
  loading,
  err,
  errorMessage,
  emptyMessage,
  renderItem,
  onRetry,
  footer,
}: AddressTabContentProps<T>): React.JSX.Element {
  const searchRef = useRef<HTMLInputElement>(null)

  return (
    <div className={"flex flex-col gap-5 w-full"}>
      {(items.length > 0 || query !== '') && (
        <SearchField
          ref={searchRef}
          value={query}
          onChange={onQueryChange}
          placeholder={ADDRESSES_SEARCH_COPY.placeholder}
          ariaLabel={ADDRESSES_SEARCH_COPY.label}
          className={TOOLBAR_SEARCH_CLASS}
        />
      )}
      <div className={"flex flex-col gap-[.625rem] w-full"}>
        {loading && <ListSkeleton rows={6} rowClassName="h-[2.5rem] rounded-[.875rem]" />}
        {!loading && err && (
          <NoResults
            tone={NoResultsTone.Error}
            noResults={errorMessage}
            action={onRetry && <RetryButton onRetry={onRetry} />}
          />
        )}
        {!loading && !err && items.length === 0 && (
          <NoResults noResults={emptyMessage} />
        )}
        {!loading && !err && items.length > 0 && visibleItems.length === 0 && (
          <NoResults
            title={ADDRESSES_SEARCH_COPY.noMatch}
            action={
              <button
                type={"button"}
                className={CHIP_ACTION}
                onClick={() => {
                  searchRef.current?.focus()
                  onQueryChange('')
                }}
              >
                {SEARCH_CLEAR_LABEL}
              </button>
            }
          />
        )}
        {!loading && !err && visibleItems.length > 0 && visibleItems.map(renderItem)}
        {!loading && !err && query.trim() === '' && footer}
      </div>
    </div>
  )
}

const TAB_VALUES = ['receiving', 'change', 'platform', 'shielded']

export default function AddressList({ coreGated = false, onExportKey }: AddressListProps): React.JSX.Element {
  const [searchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState(
    requestedTab !== null && TAB_VALUES.includes(requestedTab)
      ? requestedTab
      : coreGated ? 'platform' : 'receiving'
  )
  const [query, setQuery] = useState('')
  const { tabs } = addressesPage
  const { status } = useAuth()
  const walletId = status?.selectedWalletId ?? undefined
  const { receiving, change, loading, err } = useAdresses(walletId)
  const {
    platformAddresses,
    loading: platformLoading,
    err: platformErr,
  } = usePlatformAddresses(walletId)
  const { labelsByAddress } = useReceiveRequests(walletId)
  const [lockingAddress, setLockingAddress] = useState<string | null>(null)
  const retryAddresses = walletId === undefined ? undefined : () => refreshAddresses(walletId)
  const retryPlatformAddresses = walletId === undefined ? undefined : () => refreshPlatformAddresses(walletId)

  const handleToggleLock = async (item: WalletAddressDto): Promise<void> => {
    if (!walletId || lockingAddress != null) return
    setLockingAddress(item.address)
    try {
      await toggleWalletAddressLock(walletId, item.address, !item.isLocked)
    } catch {
      toast.error(ADDRESS_LOCK_TOGGLE_FAILED)
    } finally {
      setLockingAddress(null)
    }
  }

  useEffect(() => {
    setQuery('')
  }, [walletId])

  const visibleReceiving = useMemo(
    () => receiving.filter(item =>
      matchesAddressQuery(item.address, resolveAddressLabel(item.label, labelsByAddress.get(item.address)).label, query),
    ),
    [receiving, labelsByAddress, query],
  )
  const visibleChange = useMemo(
    () => change.filter(item =>
      matchesAddressQuery(item.address, resolveAddressLabel(item.label, labelsByAddress.get(item.address)).label, query),
    ),
    [change, labelsByAddress, query],
  )
  const visiblePlatform = useMemo(
    () => platformAddresses.filter(item =>
      matchesAddressQuery(item.platformAddress, labelsByAddress.get(item.platformAddress), query),
    ),
    [platformAddresses, labelsByAddress, query],
  )

  const handleSaveLabel = (address: string) => async (nextLabel: string): Promise<void> => {
    if (!walletId) return
    await API.setAddressLabel(walletId, address, nextLabel)
    await refreshAddresses(walletId)
  }

  const renderAddress = (item: WalletAddressDto): React.JSX.Element => {
    const resolved = resolveAddressLabel(item.label, labelsByAddress.get(item.address))
    return (
      <AddressCard
        key={item.address}
        {...item}
        label={resolved.label}
        labelLocked={resolved.lockedByReceive}
        onSaveLabel={walletId && !resolved.lockedByReceive ? handleSaveLabel(item.address) : undefined}
        lockBusy={lockingAddress === item.address}
        onToggleLock={walletId == null ? undefined : () => { void handleToggleLock(item) }}
        onExportKey={onExportKey ? () => onExportKey({ address: item.address, path: item.derivationPath }) : undefined}
      />
    )
  }

  const tabItems = [
    {
      value: 'receiving',
      label: tabs.receiving,
      content: coreGated ? <SyncGateNotice /> : (
        <TabContent
          items={receiving}
          visibleItems={visibleReceiving}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          err={err}
          errorMessage={"Failed to load addresses"}
          emptyMessage={"No addresses found"}
          renderItem={renderAddress}
          onRetry={retryAddresses}
          footer={<AddAddressSection walletId={walletId} kind={"receiving"} />}
        />
      ),
    },
    {
      value: 'change',
      label: tabs.change,
      content: coreGated ? <SyncGateNotice /> : (
        <TabContent
          items={change}
          visibleItems={visibleChange}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          err={err}
          errorMessage={"Failed to load addresses"}
          emptyMessage={"No addresses found"}
          renderItem={renderAddress}
          onRetry={retryAddresses}
          footer={<AddAddressSection walletId={walletId} kind={"change"} />}
        />
      ),
    },
    {
      value: 'platform',
      label: tabs.platform,
      content: !platformLoading && !platformErr && platformAddresses.length === 0 ? (
        <PlatformUnlockTab walletId={walletId} />
      ) : (
        <TabContent
          items={platformAddresses}
          visibleItems={visiblePlatform}
          query={query}
          onQueryChange={setQuery}
          loading={platformLoading}
          err={platformErr}
          errorMessage={"Failed to load platform addresses"}
          emptyMessage={"No platform addresses found"}
          renderItem={(item) => (
            <PlatformAddressCard
              key={item.platformAddress}
              {...item}
              label={labelsByAddress.get(item.platformAddress) ?? null}
              onExportKey={onExportKey ? () => onExportKey({ address: item.platformAddress }) : undefined}
            />
          )}
          onRetry={retryPlatformAddresses}
          footer={!platformLoading && !platformErr ? <AddAddressSection walletId={walletId} kind={"platform"} /> : undefined}
        />
      ),
    },
    {
      value: 'shielded',
      label: tabs.shielded,
      content: <ShieldedAddressTab walletId={walletId} query={query} onQueryChange={setQuery} />,
    },
  ]

  return (
    <div className={"px-12 pb-8"}>
      <div className={`relative flex ${SURFACE_PANEL}`}>
        <PageTabs
          items={tabItems}
          value={activeTab}
          onValueChange={setActiveTab}
          className={"w-full min-w-0"}
        />
      </div>
    </div>
  )
}
