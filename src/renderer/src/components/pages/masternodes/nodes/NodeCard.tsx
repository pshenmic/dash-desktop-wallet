import { HighlightedIdentifier } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2, ExternalLinkIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import ContextMenu from '@renderer/components/ui/ContextMenu'
import CopyButton from '@renderer/components/ui/CopyButton'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { DASH_UNIT } from '@renderer/constants/balance'
import { REWARDS_CHIP_COPY, WATCH_MASTERNODE_COPY } from '@renderer/constants/masternodeEnhancements'
import {
  MASTERNODE_LIST_COPY,
  MASTERNODE_META_SEPARATOR,
  NODE_CARD_COPY,
  NODE_ROW_COPY,
} from '@renderer/constants/masternodeNodes'
import { ENABLED_MASTERNODE_STATUS } from '@renderer/constants/masternodes'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import type { NodeCardProps } from '@renderer/types/MasternodeNodes'
import { creditsToDash } from '@renderer/utils/balance'
import {
  isSharedNode,
  masternodeStatus,
  masternodeStatusPillClass,
  masternodeType,
  nodeCustomLabel,
  nodeStakeDisplay,
  splitServiceDisplay,
} from '@renderer/utils/masternodeNodes'
import MasternodeTypeIcon from './MasternodeTypeIcon'

export default function NodeCard({ node, labelsByAddress, walletAddresses, rewardCredits, onOpen }: NodeCardProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const status = masternodeStatus(node.status)
  const typeBadge = masternodeType(node.type)
  const isEnabled = node.status === ENABLED_MASTERNODE_STATUS
  const shared = isSharedNode(node)
  const service = splitServiceDisplay(node.serviceAddress)
  const customLabel = nodeCustomLabel(node, labelsByAddress, walletAddresses)
  const subtitle = customLabel != null ? `${customLabel}${MASTERNODE_META_SEPARATOR}${typeBadge.text}` : typeBadge.text
  const stake = nodeStakeDisplay(node, walletAddresses)
  const fillPercent = Math.min(100, Math.max(0, stake.ratio * 100))

  return (
    <ContextMenu
      title={NODE_ROW_COPY.menuTitle}
      items={[
        {
          id: 'open',
          label: NODE_ROW_COPY.open,
          icon: <ExternalLinkIcon size={10} color={'currentColor'} />,
          onSelect: () => onOpen(node.proTxHash),
        },
        {
          id: 'copy',
          label: NODE_ROW_COPY.copy,
          icon: <CopyIcon2 size={10} color={'currentColor'} />,
          onSelect: () => { void navigator.clipboard.writeText(node.proTxHash) },
        },
      ]}
    >
      <div className={'relative flex cursor-pointer flex-col justify-between gap-4 rounded-[1.25rem] bg-dash-primary-dark-blue/4 px-[0.9375rem] py-3 text-left transition-colors hover:bg-dash-primary-dark-blue/8 dark:bg-white/6 dark:hover:bg-white/10'}>
        <button
          type={'button'}
          onClick={() => onOpen(node.proTxHash)}
          aria-label={`${NODE_ROW_COPY.open} ${node.proTxHash}`}
          className={'absolute inset-0 cursor-pointer rounded-[1.25rem] outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/60 dark:focus-visible:ring-dash-mint/60'}
        />

        <div className={'pointer-events-none flex items-start justify-between gap-2'}>
          <div className={'flex min-w-0 flex-1 items-center gap-2.5'}>
            <MasternodeTypeIcon type={node.type} size={'md'} />
            <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
              <div className={'flex flex-wrap items-baseline text-xs leading-[1.25] tabular-nums break-all dash-text-default'}>
                {service.assigned ? (
                  <>
                    <span className={'font-extrabold'}>{service.host}</span>
                    {service.port != null && <span className={'font-normal whitespace-nowrap'}>{service.port}</span>}
                  </>
                ) : (
                  <span className={'font-extrabold text-dash-primary-dark-blue/48 dark:text-white/48'}>{service.host}</span>
                )}
              </div>
              <span className={'truncate text-xs font-medium leading-[1.2] text-dash-primary-dark-blue/48 dark:text-white/48'}>
                {subtitle}
              </span>
            </div>
          </div>

          <div className={'flex shrink-0 flex-col items-end gap-1'}>
            <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2 py-1 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap ${masternodeStatusPillClass(node.status)}`}>
              {isEnabled && <span aria-hidden={'true'} className={'size-1 shrink-0 rounded-full bg-current'} />}
              <span>{status.label}</span>
            </span>
            {node.isWatchOnly === true && (
              <span className={'inline-flex shrink-0 items-center rounded-xl bg-dash-orange/12 px-2 py-0.5 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap text-amber-700 dark:text-dash-orange'}>
                {WATCH_MASTERNODE_COPY.badge}
              </span>
            )}
          </div>
        </div>

        <div className={'pointer-events-none flex flex-col gap-2'}>
          <span className={'text-[0.625rem] font-medium leading-[1.2] text-dash-primary-dark-blue/48 dark:text-white/48'}>
            {shared ? NODE_CARD_COPY.yourStakeLabel : NODE_CARD_COPY.collateralLabel}
          </span>
          <div className={'flex items-baseline justify-between gap-2 leading-none tabular-nums'}>
            <span className={'truncate text-base font-extrabold dash-text-default'}>
              {stake.amountLabel}
            </span>
            <span className={'shrink-0 text-xs font-medium text-dash-brand dark:text-dash-mint'}>
              {stake.percentLabel}
            </span>
          </div>
          <div className={'h-1.5 w-full overflow-hidden rounded-[4px] bg-dash-brand/12 dark:bg-dash-mint/12'}>
            <div
              className={'h-full rounded-[4px] bg-dash-brand dark:bg-dash-mint'}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
          {rewardCredits != null && rewardCredits > 0n && (
            <div className={'flex items-center justify-between gap-2 pt-0.5 text-[0.625rem] leading-[1.2] tabular-nums'}>
              <span className={'font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
                {REWARDS_CHIP_COPY.prefix}
              </span>
              <span className={'rounded-lg bg-dash-brand/10 px-1.5 py-0.5 font-extrabold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
                <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Reward hidden'}>
                  {`${creditsToDash(rewardCredits)} ${DASH_UNIT}`}
                </SensitiveValue>
              </span>
            </div>
          )}
        </div>

        <div className={'pointer-events-none flex min-w-0 flex-col gap-1'}>
          <span className={'text-[0.625rem] font-medium leading-[1.2] text-dash-primary-dark-blue/48 dark:text-white/48'}>
            {NODE_CARD_COPY.proTxHashLabel}
          </span>
          <div className={'flex min-w-0 items-center gap-2'}>
            <HighlightedIdentifier className={'min-w-0 flex-1 text-[0.625rem]! leading-3.5! [&>div]:leading-3.5! font-medium! break-all text-dash-primary-dark-blue dark:text-white'}>
              {node.proTxHash}
            </HighlightedIdentifier>
            <span className={'pointer-events-auto relative z-10 inline-flex shrink-0'}>
              <CopyButton
                text={node.proTxHash}
                label={NODE_ROW_COPY.copy}
                className={MASTERNODE_LIST_COPY.copyButtonClass}
              />
            </span>
          </div>
        </div>
      </div>
    </ContextMenu>
  )
}
