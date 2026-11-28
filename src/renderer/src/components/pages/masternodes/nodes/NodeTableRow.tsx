import { HighlightedIdentifier, Text, Tooltip } from '@renderer/components/dash-ui-kit-extended'
import { ChevronIcon, CopyIcon2, ExternalLinkIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import ContextMenu from '@renderer/components/ui/ContextMenu'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import StatusPill from '@renderer/components/ui/StatusPill'
import {
  MASTERNODE_META_SEPARATOR,
  NODE_CARD_COPY,
  NODE_ROW_COPY,
} from '@renderer/constants/masternodeNodes'
import { MASTERNODE_TABLE_GRID } from '@renderer/constants/masternodes'
import { SECTION_TABLE_ROW } from '@renderer/constants/sectionTable'
import type { NodeTableRowProps } from '@renderer/types/MasternodeNodes'
import {
  calculateShareSummary,
  formatOwnedShareStake,
  formatServiceAddress,
  isSharedNode,
  masternodeStatus,
  masternodeType,
  nodeCollateralDisplay,
  nodeCustomLabel,
  nodeLastPaidAgo,
  nodeLastPaidDisplay,
  nodeRolePills,
  roleDotToneClass,
  rolePillToneClass,
  sharedOwnershipBadgeText,
} from '@renderer/utils/masternodeNodes'
import MasternodeTypeIcon from './MasternodeTypeIcon'

export default function NodeTableRow({ node, labelsByAddress, now, onOpen }: NodeTableRowProps): React.JSX.Element {
  const status = masternodeStatus(node.status)
  const typeBadge = masternodeType(node.type)
  const shared = isSharedNode(node)
  const customLabel = nodeCustomLabel(node, labelsByAddress)
  const summary = shared ? calculateShareSummary(node.shares) : null
  const lastPaidAgo = nodeLastPaidAgo(node, now)
  const rolePills = nodeRolePills(node)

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
      <div className={`relative ${SECTION_TABLE_ROW} ${MASTERNODE_TABLE_GRID}`}>
        <button
          type={'button'}
          onClick={() => onOpen(node.proTxHash)}
          aria-label={`${NODE_ROW_COPY.open} ${node.proTxHash}`}
          className={'absolute inset-0 cursor-pointer outline-none focus-visible:bg-dash-primary-dark-blue/4 dark:focus-visible:bg-white/5'}
        />

        <div className={'pointer-events-none flex min-w-0 items-center gap-2'}>
          <MasternodeTypeIcon type={node.type} size={'sm'} className={'shrink-0'} />
          <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
            {customLabel != null && (
              <Text reset size={12} weight={'extrabold'} color={'brand'} className={'truncate'}>
                {customLabel}
              </Text>
            )}
            <div className={'flex min-w-0 items-start gap-1'}>
              <HighlightedIdentifier className={'min-w-0 max-w-[32.5ch] font-mono text-[.6875rem]! leading-[1.1rem]! break-all font-medium!'}>
                {node.proTxHash}
              </HighlightedIdentifier>
              <span className={'pointer-events-auto relative z-10 mt-0.5 inline-flex shrink-0'}>
                <CopyButton text={node.proTxHash} label={NODE_ROW_COPY.copy} />
              </span>
            </div>
            <Text reset size={12} weight={'medium'} color={'brand'} className={'truncate tabular-nums text-[11px]! opacity-55!'}>
              {formatServiceAddress(node.serviceAddress)}
            </Text>
          </div>
        </div>

        <div className={'pointer-events-none flex min-w-0 flex-col items-start gap-1'}>
          <Text reset size={12} weight={'bold'} color={'brand'} className={'truncate'}>
            {typeBadge.text}
          </Text>
          <div className={'flex min-w-0 flex-wrap items-center gap-1.5'}>
            {shared ? (
              summary != null && summary.ownedDuffs > 0n ? (
                <Tooltip label={formatOwnedShareStake(summary)}>
                  <span
                    onClick={() => onOpen(node.proTxHash)}
                    className={'pointer-events-auto relative z-10 inline-flex shrink-0 cursor-pointer'}
                  >
                    <CustomBadge
                      variant={'accent'}
                      size={'xs'}
                      text={sharedOwnershipBadgeText(summary)}
                      className={'shrink-0'}
                    />
                  </span>
                </Tooltip>
              ) : (
                <CustomBadge
                  variant={'accent'}
                  size={'xs'}
                  text={sharedOwnershipBadgeText(summary)}
                  className={'shrink-0'}
                />
              )
            ) : (
              <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'truncate tabular-nums'}>
                {nodeCollateralDisplay(node.type)}
              </Text>
            )}
          </div>
        </div>

        <div className={'pointer-events-none flex min-w-0 flex-col items-start gap-1'}>
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          {node.posePenaltyScore != null && node.posePenaltyScore > 0 && (
            <CustomBadge
              variant={'warning'}
              size={'xs'}
              text={`${NODE_CARD_COPY.posePenaltyPrefix} ${node.posePenaltyScore}`}
              className={'shrink-0 tabular-nums'}
            />
          )}
        </div>

        <div className={'pointer-events-none flex min-w-0 flex-col items-start gap-0.5'}>
          <Text reset size={12} weight={'bold'} color={'brand'} className={'truncate tabular-nums font-semibold!'}>
            {nodeLastPaidDisplay(node)}
          </Text>
          {lastPaidAgo != null && (
            <Text reset size={10} weight={'medium'} color={'brand'} className={'truncate tabular-nums opacity-55!'}>
              {lastPaidAgo}
            </Text>
          )}
        </div>

        <div className={'pointer-events-none flex min-w-0 flex-wrap items-center gap-1'} aria-label={NODE_CARD_COPY.rolesLabel}>
          {rolePills.map(pill => (
            <Tooltip key={pill.role} label={`${pill.label}${MASTERNODE_META_SEPARATOR}${pill.originLabel}`}>
              <span
                onClick={() => onOpen(node.proTxHash)}
                className={`pointer-events-auto relative z-10 inline-flex cursor-pointer items-center gap-1 rounded-full border px-1.5 py-0.5 ${rolePillToneClass(pill.origin)}`}
              >
                <span aria-hidden={'true'} className={`size-1.5 shrink-0 rounded-full ${roleDotToneClass(pill.origin)}`} />
                <Text reset size={10} weight={'medium'} className={'whitespace-nowrap text-inherit!'}>
                  {pill.label}
                </Text>
              </span>
            </Tooltip>
          ))}
        </div>

        <ChevronIcon size={12} color={'currentColor'} className={'pointer-events-none -rotate-90 justify-self-end dash-text-default opacity-50'} />
      </div>
    </ContextMenu>
  )
}
