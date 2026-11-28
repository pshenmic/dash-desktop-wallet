import {
  HighlightedIdentifier,
  Text,
  Tooltip,
} from '@renderer/components/dash-ui-kit-extended'
import {
  ChevronIcon,
  CopyIcon2,
  ExternalLinkIcon,
} from '@renderer/components/dash-ui-kit-extended/icons'
import ContextMenu from '@renderer/components/ui/ContextMenu'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import ShareBar from '@renderer/components/ui/ShareBar'
import StatusPill from '@renderer/components/ui/StatusPill'
import {
  MASTERNODE_META_SEPARATOR,
  NODE_CARD_COPY,
  NODE_DETAIL_COPY,
  NODE_ROW_COPY,
  NODE_SHARES_COPY,
  NODE_SHARES_FORMS,
} from '@renderer/constants/masternodeNodes'
import type { NodeCardProps } from '@renderer/types/MasternodeNodes'
import {
  calculateShareSummary,
  formatOwnedShareStake,
  formatServiceAddress,
  isSharedNode,
  masternodeChainBadge,
  masternodeStatus,
  nodeCardTitle,
  nodeCollateralDisplay,
  nodeLastPaidAgo,
  nodeLastPaidDisplay,
  nodeRolePills,
  nodeVotingWeightDisplay,
  roleDotToneClass,
  rolePillToneClass,
  sharedOwnershipBadgeText,
} from '@renderer/utils/masternodeNodes'
import MasternodeTypeIcon from './MasternodeTypeIcon'

export default function NodeCard({ node, labelsByAddress, now, onOpen }: NodeCardProps): React.JSX.Element {
  const status = masternodeStatus(node.status)
  const chainBadge = masternodeChainBadge(node.type)
  const shared = isSharedNode(node)
  const title = nodeCardTitle(node, labelsByAddress)
  const serviceLabel = formatServiceAddress(node.serviceAddress)
  const hasAssignedService = serviceLabel !== NODE_DETAIL_COPY.unassignedService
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
      <div className={'relative flex flex-col justify-between gap-3 rounded-[.9375rem] border border-dash-primary-dark-blue/10 dark:border-white/10 dash-block-5 hover:border-dash-brand/50 dark:hover:border-dash-mint/50 hover:dash-block-accent-5 transition-colors p-4'}>
        <button
          type={'button'}
          onClick={() => onOpen(node.proTxHash)}
          aria-label={`${NODE_ROW_COPY.open} ${node.proTxHash}`}
          className={'absolute inset-0 cursor-pointer rounded-[.9375rem] outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/60 dark:focus-visible:ring-dash-mint/60'}
        />

        <div className={'pointer-events-none flex items-start justify-between gap-3'}>
          <div className={'flex min-w-0 flex-1 items-start gap-3'}>
            <MasternodeTypeIcon type={node.type} size={'md'} />
            <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
              <Text reset size={14} weight={'extrabold'} color={'brand'} className={'truncate'}>
                {title}
              </Text>
              <div className={'flex min-w-0 flex-wrap items-center gap-1.5'}>
                <Tooltip label={chainBadge.label}>
                  <span
                    className={'pointer-events-auto relative z-10 inline-flex shrink-0 cursor-pointer'}
                    title={''}
                    onClick={() => onOpen(node.proTxHash)}
                  >
                    <CustomBadge text={chainBadge.text} size={'s'} className={`w-11 shrink-0 ${chainBadge.className}`} />
                  </span>
                </Tooltip>
                {shared && (
                  <CustomBadge variant={'accent'} size={'xs'} text={sharedOwnershipBadgeText(summary)} className={'shrink-0'} />
                )}
              </div>
            </div>
          </div>

          <div className={'flex shrink-0 flex-col items-end gap-1'}>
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
        </div>

        <div className={'pointer-events-none flex min-w-0 flex-col gap-1'}>
          <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'tracking-wider'}>
            {NODE_CARD_COPY.proTxHashLabel}
          </Text>
          <div className={'flex min-w-0 items-start gap-1.5'}>
            <HighlightedIdentifier className={'min-w-0 flex-1 font-mono text-xs! leading-[1.15rem]! break-all font-medium!'}>
              {node.proTxHash}
            </HighlightedIdentifier>
            <span className={'pointer-events-auto relative z-10 mt-0.5 inline-flex shrink-0'}>
              <CopyButton text={node.proTxHash} label={NODE_ROW_COPY.copy} />
            </span>
          </div>
        </div>

        <div className={'pointer-events-none flex flex-col gap-1.5'}>
          <div className={'flex items-baseline justify-between gap-3'}>
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'shrink-0 tracking-wider'}>
              {NODE_CARD_COPY.serviceLabel}
            </Text>
            <div className={'flex min-w-0 flex-col items-end gap-0.5'}>
              <div className={'flex min-w-0 items-center justify-end gap-1.5'}>
                <Text reset size={12} weight={'medium'} color={'brand'} className={'tabular-nums text-right break-all'}>
                  {serviceLabel}
                </Text>
                {hasAssignedService && (
                  <span className={'pointer-events-auto relative z-10 inline-flex shrink-0'}>
                    <CopyButton text={serviceLabel} />
                  </span>
                )}
              </div>
              {node.platformP2PPort != null && node.platformHttpPort != null && (
                <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums text-right'}>
                  {`${NODE_DETAIL_COPY.platformPorts} /${node.platformP2PPort}/${node.platformHttpPort}`}
                </Text>
              )}
            </div>
          </div>

          <div className={'flex items-start justify-between gap-3'}>
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'mt-0.5 shrink-0 tracking-wider'}>
              {NODE_CARD_COPY.payoutLabel}
            </Text>
            {shared ? (
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={80} className={'text-right'}>
                {NODE_DETAIL_COPY.sharedPayoutValue}
              </Text>
            ) : node.payeeAddress ? (
              <div className={'flex min-w-0 flex-1 items-start justify-end gap-1.5'}>
                <HighlightedIdentifier className={'min-w-0 font-mono text-xs! leading-[1.15rem]! break-all text-right'}>
                  {node.payeeAddress}
                </HighlightedIdentifier>
                <span className={'pointer-events-auto relative z-10 mt-0.5 inline-flex shrink-0'}>
                  <CopyButton text={node.payeeAddress} />
                </span>
              </div>
            ) : (
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'text-right'}>
                {NODE_DETAIL_COPY.pendingIndex}
              </Text>
            )}
          </div>
        </div>

        <div className={'pointer-events-none rounded-[.75rem] border border-dash-primary-dark-blue/[0.07] dark:border-white/[0.08] bg-dash-primary-dark-blue/[0.025] dark:bg-white/[0.03] px-3 py-2.5'}>
          {shared ? (
            <div className={'flex flex-col gap-2'}>
              <div className={'flex min-w-0 items-baseline justify-between gap-2'}>
                <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'shrink-0 tracking-wider'}>
                  {NODE_CARD_COPY.yourStakeLabel}
                </Text>
                {summary != null && (
                  <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0 tabular-nums'}>
                    {`${summary.ownedCount}/${summary.totalCount} ${summary.totalCount === 1 ? NODE_SHARES_FORMS.one : NODE_SHARES_FORMS.other}`}
                  </Text>
                )}
              </div>
              <Text reset size={12} weight={'bold'} color={'brand'} className={'truncate tabular-nums'}>
                {summary != null && summary.ownedDuffs > 0n
                  ? formatOwnedShareStake(summary)
                  : NODE_SHARES_COPY.sharedCollateral}
              </Text>
              <ShareBar share={summary?.ownedRatio ?? 0} />
            </div>
          ) : (
            <div className={'grid grid-cols-3 gap-2.5'}>
              <div className={'flex min-w-0 flex-col gap-0.5'}>
                <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'tracking-wider'}>
                  {NODE_CARD_COPY.collateralLabel}
                </Text>
                <Text reset size={12} weight={'bold'} color={'brand'} className={'truncate tabular-nums'}>
                  {nodeCollateralDisplay(node.type)}
                </Text>
              </div>
              <div className={'flex min-w-0 flex-col gap-0.5'}>
                <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'tracking-wider'}>
                  {NODE_CARD_COPY.votingWeightLabel}
                </Text>
                <Text reset size={12} weight={'bold'} color={'brand'} className={'truncate tabular-nums'}>
                  {nodeVotingWeightDisplay(node.type)}
                </Text>
              </div>
              <div className={'flex min-w-0 flex-col gap-0.5'}>
                <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'tracking-wider'}>
                  {NODE_CARD_COPY.lastPaidLabel}
                </Text>
                <Text reset size={12} weight={'bold'} color={'brand'} className={'truncate tabular-nums'}>
                  {nodeLastPaidDisplay(node)}
                </Text>
                {lastPaidAgo != null && (
                  <Text reset size={10} weight={'medium'} color={'brand'} className={'truncate tabular-nums opacity-55!'}>
                    {lastPaidAgo}
                  </Text>
                )}
              </div>
            </div>
          )}
        </div>

        <div className={'pointer-events-none flex items-center justify-between gap-2'}>
          <div className={'flex min-w-0 flex-wrap items-center gap-1.5'} aria-label={NODE_CARD_COPY.rolesLabel}>
            {rolePills.map(pill => (
              <span
                key={pill.role}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${rolePillToneClass(pill.origin)}`}
              >
                <span aria-hidden={'true'} className={`size-1.5 shrink-0 rounded-full ${roleDotToneClass(pill.origin)}`} />
                <Text reset size={10} weight={'medium'} className={'whitespace-nowrap text-inherit!'}>
                  {`${pill.label}${MASTERNODE_META_SEPARATOR}${pill.originLabel}`}
                </Text>
              </span>
            ))}
          </div>
          <ChevronIcon size={12} color={'currentColor'} className={'shrink-0 -rotate-90 dash-text-default opacity-50'} />
        </div>
      </div>
    </ContextMenu>
  )
}
