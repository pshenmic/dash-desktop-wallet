import { HighlightedIdentifier } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2, ExternalLinkIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import ContextMenu from '@renderer/components/ui/ContextMenu'
import CopyButton from '@renderer/components/ui/CopyButton'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { DASH_UNIT } from '@renderer/constants/balance'
import { REWARDS_CHIP_COPY, WATCH_MASTERNODE_COPY } from '@renderer/constants/masternodeEnhancements'
import { MASTERNODE_LIST_COPY, MASTERNODE_ROW_REGULAR_ICON_SURFACE, NODE_ROW_COPY } from '@renderer/constants/masternodeNodes'
import { ENABLED_MASTERNODE_STATUS, EVO_MASTERNODE_TYPE } from '@renderer/constants/masternodes'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import type { NodeTableRowProps } from '@renderer/types/MasternodeNodes'
import { creditsToDash } from '@renderer/utils/balance'
import {
  masternodeStatus,
  masternodeStatusPillClass,
  masternodeType,
  masternodeTypePillClass,
  nodeCustomLabel,
  nodeStakeDisplay,
  splitServiceDisplay,
} from '@renderer/utils/masternodeNodes'
import MasternodeTypeIcon from './MasternodeTypeIcon'

export default function NodeTableRow({ node, labelsByAddress, walletAddresses, rewardCredits, onOpen }: NodeTableRowProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const status = masternodeStatus(node.status)
  const typeBadge = masternodeType(node.type)
  const isEvo = node.type === EVO_MASTERNODE_TYPE
  const isEnabled = node.status === ENABLED_MASTERNODE_STATUS
  const service = splitServiceDisplay(node.serviceAddress)
  const customLabel = nodeCustomLabel(node, labelsByAddress, walletAddresses)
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
      <div className={'relative flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-dash-primary-dark-blue/4 px-[0.9375rem] py-2.5 transition-colors hover:bg-dash-primary-dark-blue/8 dark:bg-white/6 dark:hover:bg-white/10'}>
        <button
          type={'button'}
          onClick={() => onOpen(node.proTxHash)}
          aria-label={`${NODE_ROW_COPY.open} ${node.proTxHash}`}
          className={'absolute inset-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/60 dark:focus-visible:ring-dash-mint/60'}
        />

        <div className={'pointer-events-none flex min-w-0 flex-1 items-center gap-2'}>
          <MasternodeTypeIcon
            type={node.type}
            size={'row'}
            className={isEvo ? undefined : MASTERNODE_ROW_REGULAR_ICON_SURFACE}
          />
          <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
            <div className={'flex flex-wrap items-center gap-2'}>
              <span className={'text-xs leading-none tabular-nums'}>
                {service.assigned ? (
                  <>
                    <span className={'font-extrabold dash-text-default'}>{service.host}</span>
                    {service.port != null && (
                      <span className={'font-medium text-dash-primary-dark-blue/64 dark:text-white/48'}>{service.port}</span>
                    )}
                  </>
                ) : (
                  <span className={'font-extrabold text-dash-primary-dark-blue/48 dark:text-white/48'}>{service.host}</span>
                )}
              </span>

              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2 py-1 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap ${masternodeStatusPillClass(node.status)}`}>
                {isEnabled && <span aria-hidden={'true'} className={'size-1 shrink-0 rounded-full bg-current'} />}
                <span>{status.label}</span>
              </span>

              <span className={`inline-flex shrink-0 items-center justify-center rounded-xl px-2 py-1 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap ${masternodeTypePillClass(node.type)}`}>
                {typeBadge.text}
              </span>

              {node.isWatchOnly === true && (
                <span className={'inline-flex shrink-0 items-center rounded-xl bg-dash-orange/12 px-2 py-1 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap text-amber-700 dark:text-dash-orange'}>
                  {WATCH_MASTERNODE_COPY.badge}
                </span>
              )}

              {rewardCredits != null && rewardCredits > 0n && (
                <span className={'inline-flex shrink-0 items-center rounded-xl bg-dash-brand/10 px-2 py-1 text-[0.625rem] font-extrabold leading-[1.2] whitespace-nowrap tabular-nums text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
                  <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Reward hidden'}>
                    {`${REWARDS_CHIP_COPY.prefix}: ${creditsToDash(rewardCredits)} ${DASH_UNIT}`}
                  </SensitiveValue>
                </span>
              )}

              {customLabel != null && (
                <span className={'max-w-[12rem] truncate text-[0.625rem] font-medium leading-[1.2] text-dash-primary-dark-blue/64 dark:text-white/48'}>
                  {customLabel}
                </span>
              )}
            </div>

            <div className={'flex min-w-0 items-center gap-1.5'}>
              <HighlightedIdentifier className={'min-w-0 text-[0.625rem]! leading-3.5! [&>div]:leading-3.5! font-medium! break-all text-dash-primary-dark-blue dark:text-white'}>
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

        <div className={'pointer-events-none flex w-32 shrink-0 flex-col items-end justify-center gap-1.5'}>
          <div className={'flex w-full items-baseline justify-between gap-2 leading-[1.2] whitespace-nowrap tabular-nums'}>
            <span className={'text-sm font-extrabold dash-text-default'}>{stake.amountLabel}</span>
            <span className={'text-xs font-medium text-dash-brand dark:text-dash-mint'}>{stake.percentLabel}</span>
          </div>
          <div className={'h-1 w-full overflow-hidden rounded-[4px] bg-dash-brand/12 dark:bg-dash-mint/12'}>
            <div
              className={'h-full rounded-[4px] bg-dash-brand dark:bg-dash-mint'}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>
      </div>
    </ContextMenu>
  )
}
