import { Tooltip } from '@renderer/components/dash-ui-kit-extended'
import { MasternodeCardsViewIcon, MasternodeListViewIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import { MASTERNODE_VIEW_MODE_OPTIONS, NODE_CARD_COPY } from '@renderer/constants/masternodeNodes'
import { MasternodeViewMode } from '@renderer/enums/Masternodes'
import type { MasternodeViewSwitchProps } from '@renderer/types/MasternodeNodes'

export default function MasternodeViewSwitch({
  value,
  onChange,
}: MasternodeViewSwitchProps): React.JSX.Element {
  return (
    <div
      role={'group'}
      aria-label={NODE_CARD_COPY.viewModeLabel}
      className={'inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-dash-primary-dark-blue/4 p-1 dark:bg-white/6'}
    >
      {MASTERNODE_VIEW_MODE_OPTIONS.map(({ value: optionValue, label }) => {
        const active = value === optionValue
        const Icon = optionValue === MasternodeViewMode.List ? MasternodeListViewIcon : MasternodeCardsViewIcon
        return (
          <Tooltip key={optionValue} label={label}>
            <button
              type={'button'}
              aria-label={label}
              aria-pressed={active}
              onClick={() => onChange(optionValue)}
              className={`flex size-6 cursor-pointer items-center justify-center rounded-lg transition-colors duration-150 ${
                active
                  ? 'bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                  : 'text-dash-primary-dark-blue/48 hover:text-dash-primary-dark-blue/75 dark:text-white/48 dark:hover:text-white/75'
              }`}
            >
              <Icon size={13} color={'currentColor'} />
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}
