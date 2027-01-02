import { useRef, useState } from 'react'
import { FilterIcon } from '@renderer/components/dash-ui-kit-extended'
import { transactionsPage } from '@renderer/constants'
import {
  FILTER_POPOVER_OPTION_ACTIVE_CLASS,
  FILTER_TRIGGER_ACTIVE_CLASS,
  FILTER_TRIGGER_BASE_CLASS,
  FILTER_TRIGGER_IDLE_CLASS,
} from '@renderer/constants/listToolbar'
import { useClickOutside } from '@renderer/hooks/useClickOutside'
import { changeTxFilterSource, transactionTypeOptions } from '@renderer/utils/transactionFilters'
import type { FilterSectionProps, TransactionsFilterProps } from '@renderer/types/WalletTransaction'
import {
  DEFAULT_TX_FILTER,
  TX_BALANCE_CHANGE_OPTIONS,
  TX_FILTER_LABELS,
  TX_SOURCE_OPTIONS,
} from '@renderer/constants/transactionFilters'
import { POPOVER, POPOVER_OPTION } from '@renderer/constants/surfaces'

function FilterSection<T extends string>({ label, options, selected, onSelect }: FilterSectionProps<T>): React.JSX.Element {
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
            className={`flex w-full items-center text-left text-xs font-medium dash-text-default ${POPOVER_OPTION} ${active ? FILTER_POPOVER_OPTION_ACTIVE_CLASS : ''}`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export default function TransactionsFilter(props: TransactionsFilterProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, () => setOpen(false))

  const { filter: filterLabel, filters } = transactionsPage.transactions

  return (
    <div className={'relative shrink-0'} ref={ref}>
      <button
        type={'button'}
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
        className={`${FILTER_TRIGGER_BASE_CLASS} ${props.active ? FILTER_TRIGGER_ACTIVE_CLASS : FILTER_TRIGGER_IDLE_CLASS}`}
      >
        <FilterIcon size={12} color={'currentColor'} />
        <span>{filterLabel}</span>
        {props.active && <span aria-hidden={'true'} className={'size-1.5 rounded-full bg-current'} />}
      </button>

      {open && (
        <div className={`absolute right-0 top-[calc(100%+.375rem)] z-30 flex max-h-[65vh] w-72 flex-col gap-2 overflow-y-auto ${POPOVER}`}>
          {props.active && (
            <div className={'flex justify-end px-1.5 pt-0.5'}>
              <button
                type={'button'}
                onClick={() => props.onChange({ ...DEFAULT_TX_FILTER, search: props.filter.search })}
                className={'cursor-pointer text-[0.6875rem] font-medium text-dash-brand hover:opacity-80 dark:text-dash-mint'}
              >
                {filters.clearFilters}
              </button>
            </div>
          )}
          <FilterSection
            label={TX_FILTER_LABELS.source}
            options={TX_SOURCE_OPTIONS}
            selected={props.filter.source}
            onSelect={(source) => props.onChange(changeTxFilterSource(props.filter, source))}
          />
          <FilterSection
            label={TX_FILTER_LABELS.balanceChange}
            options={TX_BALANCE_CHANGE_OPTIONS}
            selected={props.filter.balanceChange}
            onSelect={(balanceChange) => props.onChange({ ...props.filter, balanceChange })}
          />
          <FilterSection
            label={filters.type.label}
            options={transactionTypeOptions(props.core, props.platform, props.filter.source)}
            selected={props.filter.type}
            onSelect={(type) => props.onChange({ ...props.filter, type })}
          />
        </div>
      )}
    </div>
  )
}
