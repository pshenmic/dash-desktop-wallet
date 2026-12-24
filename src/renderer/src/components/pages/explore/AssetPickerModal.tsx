import { useMemo, useState } from 'react'
import { CheckmarkIcon, SearchIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Modal from '@renderer/components/ui/Modal'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import { DEX_PROVIDER_SHORT, SWAP_COPY, SWAP_INPUT_CLASS } from '@renderer/constants/explore'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { AssetPickerModalProps } from '@renderer/types/Explore'
import { formatDexUnitPrice } from '@renderer/utils/dex'
import AssetIcon from './AssetIcon'

export default function AssetPickerModal({
  open,
  assets,
  selectedId,
  direction,
  onSelect,
  onClose,
}: AssetPickerModalProps): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [chainFilter, setChainFilter] = useState<string>('ALL')

  const eligible = useMemo(
    () => assets.filter(a => (direction === 'buy' ? a.supportsBuy : a.supportsSell)),
    [assets, direction],
  )

  const chains = useMemo(() => {
    const counts = new Map<string, number>()
    for (const a of eligible) counts.set(a.chain, (counts.get(a.chain) ?? 0) + 1)
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([chain]) => chain)
  }, [eligible])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return eligible.filter(a => {
      if (chainFilter !== 'ALL' && a.chain !== chainFilter) return false
      if (!q) return true
      return (
        a.symbol.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.chain.toLowerCase().includes(q) ||
        a.chainName.toLowerCase().includes(q)
      )
    })
  }, [eligible, chainFilter, query])

  return (
    <Modal open={open} onClose={onClose} title={SWAP_COPY.selectAsset} size={ModalSize.Md}>
      <div className={'mt-4 flex flex-col gap-3'}>
        <div className={'relative'}>
          <SearchIcon
            size={14}
            color={'currentColor'}
            className={'pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-dash-primary-dark-blue/40 dark:text-white/40'}
          />
          <input
            type={'text'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={SWAP_COPY.searchAssetsPlaceholder}
            autoFocus
            className={`${SWAP_INPUT_CLASS} pl-10`}
          />
        </div>

        <div className={'flex flex-wrap gap-1.5'}>
          {(['ALL', ...chains] as const).map((chain) => {
            const active = chainFilter === chain
            return (
              <button
                key={chain}
                type={'button'}
                onClick={() => setChainFilter(chain)}
                className={
                  active
                    ? 'cursor-pointer rounded-full bg-dash-brand px-3 py-1 text-xs font-semibold text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                    : 'cursor-pointer rounded-full bg-dash-primary-dark-blue/6 px-3 py-1 text-xs font-medium text-dash-primary-dark-blue/70 transition-colors hover:bg-dash-primary-dark-blue/10 dark:bg-white/8 dark:text-white/70 dark:hover:bg-white/14'
                }
              >
                {chain === 'ALL' ? SWAP_COPY.allChains : chain}
              </button>
            )
          })}
        </div>

        <div className={'flex max-h-[22rem] flex-col divide-y divide-dash-primary-dark-blue/8 overflow-y-auto rounded-2xl border border-dash-primary-dark-blue/10 dark:divide-white/8 dark:border-white/10'}>
          {filtered.length === 0 ? (
            <div className={'py-10 text-center'}>
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                {SWAP_COPY.noAssetsFound}
              </Text>
            </div>
          ) : (
            filtered.map((asset) => {
              const selected = selectedId?.toLowerCase() === asset.id.toLowerCase()
              return (
                <button
                  key={asset.id}
                  type={'button'}
                  onClick={() => { onSelect(asset); onClose() }}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-dash-primary-dark-blue/4 dark:hover:bg-white/6 ${selected ? 'bg-dash-brand/6 dark:bg-dash-mint/8' : ''}`}
                >
                  <div className={'flex min-w-0 items-center gap-3'}>
                    <AssetIcon symbol={asset.symbol} chain={asset.chain} size={'md'} />
                    <div className={'flex min-w-0 flex-col gap-0.5'}>
                      <div className={'flex items-center gap-2'}>
                        <Text reset size={14} weight={'bold'} color={'brand'} className={'dash-text-default'}>
                          {asset.symbol}
                        </Text>
                        <Text reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'truncate'}>
                          {asset.chainName}
                        </Text>
                      </div>
                      <div className={'flex items-center gap-1.5'}>
                        {asset.nearAssetId && (
                          <CustomBadge variant={'accent'} text={DEX_PROVIDER_SHORT.near} />
                        )}
                        {asset.mayaAssetId && (
                          <CustomBadge variant={'muted'} text={DEX_PROVIDER_SHORT.maya} />
                        )}
                        {asset.halted && (
                          <CustomBadge variant={'warning'} text={'Halted'} />
                        )}
                      </div>
                    </div>
                  </div>
                  <div className={'flex shrink-0 items-center gap-2.5'}>
                    <Text reset size={12} weight={'medium'} color={'brand'} opacity={60} className={'tabular-nums'}>
                      {formatDexUnitPrice(asset.priceUsd)}
                    </Text>
                    {selected && (
                      <span className={'flex size-5 items-center justify-center rounded-full bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'}>
                        <CheckmarkIcon size={10} color={'currentColor'} />
                      </span>
                    )}
                  </div>
                </button>
              )
            })
          )}
        </div>
      </div>
    </Modal>
  )
}
