import { HighlightedIdentifier } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2, ExternalLinkIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import ContextMenu from '@renderer/components/ui/ContextMenu'
import CopyButton from '@renderer/components/ui/CopyButton'
import { MASTERNODE_LIST_COPY, NODE_ROW_COPY } from '@renderer/constants/masternodeNodes'
import { ENABLED_MASTERNODE_STATUS, EVO_MASTERNODE_TYPE, MASTERNODE_TABLE_GRID } from '@renderer/constants/masternodes'
import type { NodeTableRowProps } from '@renderer/types/MasternodeNodes'
import {
  masternodeStatus,
  masternodeStatusPillClass,
  masternodeType,
  nodeCustomLabel,
  nodeStakeDisplay,
  splitServiceDisplay,
} from '@renderer/utils/masternodeNodes'
import MasternodeTypeIcon from './MasternodeTypeIcon'

export default function NodeTableRow({ node, labelsByAddress, walletAddresses, onOpen }: NodeTableRowProps): React.JSX.Element {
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
      <div className={`relative ${MASTERNODE_TABLE_GRID} cursor-pointer rounded-xl bg-dash-primary-dark-blue/4 px-[0.9375rem] py-2.5 transition-colors hover:bg-dash-primary-dark-blue/8 dark:bg-white/6 dark:hover:bg-white/10`}>
        <button
          type={'button'}
          onClick={() => onOpen(node.proTxHash)}
          aria-label={`${NODE_ROW_COPY.open} ${node.proTxHash}`}
          className={'absolute inset-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/60 dark:focus-visible:ring-dash-mint/60'}
        />

        <div className={'pointer-events-none flex min-w-0 items-center gap-2'}>
          <MasternodeTypeIcon type={node.type} size={'sm'} />
          <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
            {customLabel != null && (
              <span className={'truncate text-[0.625rem] font-extrabold leading-3 dash-text-default'}>
                {customLabel}
              </span>
            )}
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

        <div className={'pointer-events-none min-w-0 text-[0.625rem] font-medium leading-3.5 tabular-nums break-all'}>
          {service.assigned ? (
            <>
              <span className={'dash-text-default'}>{service.host}</span>
              {service.port != null && (
                <span className={'text-dash-primary-dark-blue/64 dark:text-white/48'}>{service.port}</span>
              )}
            </>
          ) : (
            <span className={'text-dash-primary-dark-blue/48 dark:text-white/48'}>{service.host}</span>
          )}
        </div>

        <div className={`pointer-events-none text-right text-[0.625rem] font-medium whitespace-nowrap ${
          isEvo ? 'text-dash-brand dark:text-dash-mint' : 'dash-text-default'
        }`}>
          {typeBadge.text}
        </div>

        <div className={'pointer-events-none flex justify-end'}>
          <span className={`inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap ${masternodeStatusPillClass(node.status)}`}>
            {isEnabled && <span aria-hidden={'true'} className={'size-1 shrink-0 rounded-full bg-current'} />}
            <span>{status.label}</span>
          </span>
        </div>

        <div className={'pointer-events-none flex flex-col items-end justify-center gap-1.5'}>
          <div className={'flex items-center justify-end gap-1 whitespace-nowrap text-[0.625rem] leading-[1.2] tabular-nums'}>
            <span className={'font-extrabold text-dash-brand dark:text-dash-mint'}>{stake.percentLabel}</span>
            <span className={'font-medium text-dash-brand/64 dark:text-dash-mint/64'}>{stake.amountLabel}</span>
          </div>
          <div className={'h-0.5 w-[4.1875rem] overflow-hidden rounded-full bg-dash-brand/12 dark:bg-dash-mint/12'}>
            <div
              className={'h-full rounded-full bg-dash-brand dark:bg-dash-mint'}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>
      </div>
    </ContextMenu>
  )
}
