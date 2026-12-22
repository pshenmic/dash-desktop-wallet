import { useMemo, useRef, useState } from 'react'
import { FilterIcon } from '@renderer/components/dash-ui-kit-extended'
import { MASTERNODE_LIST_COPY } from '@renderer/constants/masternodeNodes'
import { POPOVER, POPOVER_OPTION } from '@renderer/constants/surfaces'
import { NodeSegment } from '@renderer/enums/Masternodes'
import { useClickOutside } from '@renderer/hooks/useClickOutside'
import type { MasternodesFilterProps } from '@renderer/types/MasternodeNodes'
import type { SegmentOption } from '@renderer/types/SegmentedControl'
import { nodeSegmentOptions, nodeTypeFilterOptions } from '@renderer/utils/masternodeNodes'

function FilterSection<T extends string>({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string
  options: SegmentOption<T>[]
  selected: T
  onSelect: (value: T) => void
}): React.JSX.Element {
  return (
    <div className={'flex flex-col gap-0.5'}>
      <span className={'px-2.5 py-1 text-[0.625rem] font-medium uppercase tracking-[0.08em] text-dash-primary-dark-blue/40 dark:text-white/40'}>
        {label}
      </span>
      {options.map((option) => {
        const active = option.value === selected
        return (
          <button
            key={option.value}
            type={'button'}
            aria-pressed={active}
            onClick={() => onSelect(option.value)}
            className={`flex w-full items-center text-left text-xs font-medium dash-text-default ${POPOVER_OPTION} ${
              active ? 'bg-dash-brand/10 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint' : ''
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export default function MasternodesFilter({
  nodes,
  query,
  segment,
  typeFilter,
  walletAddresses,
  onSegmentChange,
  onTypeFilterChange,
  onClear,
}: MasternodesFilterProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, () => setOpen(false))

  const hasActiveFilter = segment !== NodeSegment.All || typeFilter !== 'all'
  const segmentOptions = useMemo(
    () => nodeSegmentOptions(nodes, query, walletAddresses, typeFilter),
    [nodes, query, walletAddresses, typeFilter],
  )
  const typeOptions = useMemo(
    () => nodeTypeFilterOptions(nodes, query, segment, walletAddresses),
    [nodes, query, segment, walletAddresses],
  )

  return (
    <div className={'relative shrink-0'} ref={ref}>
      <button
        type={'button'}
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className={`inline-flex h-8 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-dash-brand dark:focus-visible:outline-dash-mint ${
          hasActiveFilter
            ? 'bg-dash-brand/12 text-dash-brand hover:bg-dash-brand/18 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'
            : 'bg-dash-primary-dark-blue/4 dash-text-default hover:bg-dash-primary-dark-blue/8 dark:bg-white/6 dark:hover:bg-white/10'
        }`}
      >
        <FilterIcon size={12} color={'currentColor'} />
        <span>{MASTERNODE_LIST_COPY.filtersButton}</span>
        {hasActiveFilter && <span aria-hidden={'true'} className={'size-1.5 rounded-full bg-current'} />}
      </button>

      {open && (
        <div className={`absolute right-0 top-[calc(100%+.375rem)] z-30 flex max-h-[65vh] w-60 flex-col gap-2 overflow-y-auto ${POPOVER}`}>
          {hasActiveFilter && (
            <div className={'flex justify-end px-1.5 pt-0.5'}>
              <button
                type={'button'}
                onClick={onClear}
                className={'cursor-pointer text-[0.6875rem] font-medium text-dash-brand hover:opacity-80 dark:text-dash-mint'}
              >
                {MASTERNODE_LIST_COPY.clearFilters}
              </button>
            </div>
          )}
          <FilterSection
            label={MASTERNODE_LIST_COPY.accessFilterLabel}
            options={segmentOptions}
            selected={segment}
            onSelect={onSegmentChange}
          />
          <FilterSection
            label={MASTERNODE_LIST_COPY.typeFilterLabel}
            options={typeOptions}
            selected={typeFilter}
            onSelect={onTypeFilterChange}
          />
        </div>
      )}
    </div>
  )
}
