import { DeleteIcon, HighlightedIdentifier } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2, ExternalLinkIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import ContextMenu from '@renderer/components/ui/ContextMenu'
import CopyButton from '@renderer/components/ui/CopyButton'
import CountryFlag from '@renderer/components/ui/CountryFlag'
import { normalizeCountryCode } from '@renderer/utils/countryFlag'
import {
  MASTERNODE_LIST_COPY,
  MASTERNODE_META_SEPARATOR,
  NODE_CARD_COPY,
  NODE_PAYOUT_COPY,
  NODE_POSE_PENALTY_PILL_CLASS,
  NODE_ROW_COPY,
} from '@renderer/constants/masternodeNodes'
import { ENABLED_MASTERNODE_STATUS } from '@renderer/constants/masternodes'
import type { MasternodesNodeCardProps } from '@renderer/types/MasternodeStats'
import {
  isSharedNode,
  masternodeStatus,
  masternodeStatusPillClass,
  masternodeType,
  nodeCustomLabel,
  nodeLastPayoutLabel,
  nodePosePenaltyLabel,
  nodeStakeDisplay,
  splitServiceDisplay,
} from '@renderer/utils/masternodeNodes'
import { removeImportedKeysMenuLabel } from '@renderer/utils/masternodeStatsView'
import MasternodeTypeIcon from './MasternodeTypeIcon'

export default function NodeCard({
  node,
  labelsByAddress,
  walletAddresses,
  now,
  onOpen,
  onRemoveImportedKeys,
}: MasternodesNodeCardProps): React.JSX.Element {
  const status = masternodeStatus(node.status)
  const typeBadge = masternodeType(node.type)
  const isEnabled = node.status === ENABLED_MASTERNODE_STATUS
  const shared = isSharedNode(node)
  const service = splitServiceDisplay(node.serviceAddress)
  const customLabel = nodeCustomLabel(node, labelsByAddress, walletAddresses)
  const subtitle = customLabel != null ? `${customLabel}${MASTERNODE_META_SEPARATOR}${typeBadge.text}` : typeBadge.text
  const stake = nodeStakeDisplay(node, walletAddresses)
  const fillPercent = Math.min(100, Math.max(0, stake.ratio * 100))
  const lastPayout = nodeLastPayoutLabel(node, now)
  const posePenalty = nodePosePenaltyLabel(node.posePenaltyScore)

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
        ...(onRemoveImportedKeys != null && node.importedRoles.length > 0 ? [{
          id: 'remove-imported-keys',
          label: removeImportedKeysMenuLabel(node.importedRoles.length),
          icon: <DeleteIcon size={10} color={'currentColor'} />,
          tone: 'danger' as const,
          onSelect: () => onRemoveImportedKeys(node.proTxHash),
        }] : []),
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
              <div className={'flex flex-wrap items-baseline text-xs leading-[1.25] tabular-nums dash-text-default'}>
                {service.assigned ? (
                  <>
                    <span className={'inline-flex items-center gap-1.5 whitespace-nowrap'}>
                      {normalizeCountryCode(node.countryCode) !== null && (
                        <span className={'pointer-events-auto relative z-10 inline-flex shrink-0'}>
                          <CountryFlag code={node.countryCode} size={'sm'} />
                        </span>
                      )}
                      <span className={'font-extrabold'}>{service.host}</span>
                    </span>
                    {service.port != null && <span className={'font-normal whitespace-nowrap'}>{service.port}</span>}
                  </>
                ) : (
                  <span className={'font-extrabold text-dash-primary-dark-blue/48 dark:text-white/48'}>{service.host}</span>
                )}
              </div>
              <div className={'flex min-w-0 items-center gap-1.5'}>
                <span className={'truncate text-xs font-medium leading-[1.2] text-dash-primary-dark-blue/48 dark:text-white/48'}>
                  {subtitle}
                </span>
                {posePenalty != null && (
                  <span className={`inline-flex shrink-0 items-center rounded-xl px-2 py-0.5 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap tabular-nums ${NODE_POSE_PENALTY_PILL_CLASS}`}>
                    {posePenalty}
                  </span>
                )}
              </div>
            </div>
          </div>

          <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2 py-1 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap ${masternodeStatusPillClass(node.status)}`}>
            {isEnabled && <span aria-hidden={'true'} className={'size-1 shrink-0 rounded-full bg-current'} />}
            <span>{status.label}</span>
          </span>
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
        </div>

        <div className={'pointer-events-none flex items-center justify-between gap-2 text-xs leading-[1.2]'}>
          <span className={'font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
            {NODE_PAYOUT_COPY.lastPayoutLabel}
          </span>
          <span className={'font-medium whitespace-nowrap tabular-nums text-dash-primary-dark-blue/72 dark:text-white/72'}>
            {lastPayout}
          </span>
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
