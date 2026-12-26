import { useMemo, useState } from 'react'
import { Button, DeleteIcon, ExternalLinkIcon, HighlightedIdentifier, Text, Tooltip } from '@renderer/components/dash-ui-kit-extended'
import {
  BoxIcon,
  CalendarIconHighlighted,
  CheckIcon,
  ContactsIcon,
  DocumentIcon,
  EditIcon,
  InfoCircleIcon,
  KeyIcon,
  ServerIcon,
  SignIcon,
  TurnOffIcon,
  WalletIcon,
  WebIcon,
} from '@renderer/components/dash-ui-kit-extended/icons'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import DetailToken from '@renderer/components/pages/transactions/TransactionDetailToken'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import CountryFlag from '@renderer/components/ui/CountryFlag'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import NoResults from '@renderer/components/ui/NoResults'
import PageHeader from '@renderer/components/ui/PageHeader'
import RetryButton from '@renderer/components/ui/RetryButton'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import StatusPill from '@renderer/components/ui/StatusPill'
import type { MasternodeKeyRole } from '@renderer/api/types'
import { ADDRESS_ROW_EXPLORER_LABEL, ADDRESS_ROW_ICON_BUTTON_CLASS } from '@renderer/constants/addressRow'
import {
  DEFAULT_NODE_HISTORY_PERIOD,
  KEY_ROW_ROLES,
  NODE_CHARTS_COPY,
  NODE_DETAIL_INLINE_REMOVE_BUTTON_CLASS,
  NODE_HISTORY_PERIOD_OPTIONS,
} from '@renderer/constants/masternodeDetail'
import {
  DISSOLVED_MASTERNODE_STATUS,
  DISSOLVING_MASTERNODE_STATUS,
  EVO_MASTERNODE_TYPE,
  REGISTERING_MASTERNODE_STATUS,
  UNIX_SECOND_MS,
} from '@renderer/constants/masternodes'
import {
  MASTERNODE_LIST_COPY,
  MASTERNODE_META_SEPARATOR,
  NODE_DETAIL_COPY,
  NODE_DETAIL_ICON_CLASS,
  NODE_DETAIL_ROW_CLASS,
} from '@renderer/constants/masternodeNodes'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { ICON_CHIP, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { TRANSACTION_DETAIL_CARD_CLASS } from '@renderer/constants/transactionsPage'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { MasternodeDetailModal } from '@renderer/enums/Masternodes'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { SegmentedControlAppearance } from '@renderer/enums/SegmentedControlAppearance'
import { useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { useMasternodeHistory } from '@renderer/hooks/useMasternodeHistory'
import { useMasternodeStats } from '@renderer/hooks/useMasternodeStats'
import { refreshMasternodes, useImportedMasternodeKeys, useMasternodes } from '@renderer/hooks/useMasternodes'
import { useNow } from '@renderer/hooks/useNow'
import { useReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import type { NodeHistoryPeriod } from '@renderer/types/MasternodeDetail'
import type { NodeDetailProps, NodeIdentifierRow } from '@renderer/types/MasternodeScreens'
import { addressUrl, openExternal, transactionUrl } from '@renderer/utils/explorer'
import {
  importedKeysForRole,
  inlineRemoveKeyTooltip,
  resolveLastPayout,
} from '@renderer/utils/masternodeDetail'
import {
  calculateShareSummary,
  canRevokeNode,
  canUpdateNodeRegistrar,
  canUpdateNodeService,
  formatBlockHeight,
  formatServiceAddress,
  isSharedNode,
  keyOriginBadge,
  masternodeStatus,
  masternodeType,
  nodeCardTitle,
  nodeDetailCollateralDisplay,
  nodeImportedKeys,
  nodeVotingAccessLabel,
  revokeNodeDisabledReason,
  sharedOwnershipBadgeText,
  updateRegistrarDisabledReason,
  updateServiceDisabledReason,
} from '@renderer/utils/masternodeNodes'
import {
  canDissolveRegularNode,
  dissolveRegularNodeDisabledReason,
} from '@renderer/utils/regularDissolve'
import {
  canDissolveSharedNode,
  dissolveSharedNodeDisabledReason,
  findPendingDissolve,
  isHistoryDissolved,
} from '@renderer/utils/sharedDissolve'
import { formatAgo } from '@renderer/utils/timeLeft'
import DissolveSharedMasternodeModal from '../shared/DissolveSharedMasternodeModal'
import NodeCumulativeYieldChart from './detail/NodeCumulativeYieldChart'
import NodeHistorySection from './detail/NodeHistorySection'
import NodeKpiGrid from './detail/NodeKpiGrid'
import NodePayoutsChart from './detail/NodePayoutsChart'
import DissolveRegularMasternodeModal from './DissolveRegularMasternodeModal'
import MasternodeTypeIcon from './MasternodeTypeIcon'
import NodeSharesCard from './NodeSharesCard'
import RemoveImportedKeysModal from './RemoveImportedKeysModal'
import RevokeMasternodeModal from './RevokeMasternodeModal'
import UpdateRegistrarModal from './UpdateRegistrarModal'
import UpdateServiceModal from './UpdateServiceModal'

export default function NodeDetail({ walletId, proTxHash, onBack }: NodeDetailProps): React.JSX.Element {
  const network = useAuth().status?.network
  const { nodes, allNodes, discovered, loading, err } = useMasternodes(walletId)
  const { importedKeys } = useImportedMasternodeKeys(walletId)
  const { history, loading: historyLoading } = useMasternodeHistory(walletId, proTxHash)
  const { stats, loading: statsLoading } = useMasternodeStats(walletId)
  const walletAddresses = useWalletAddressSet(walletId)
  const { labelsByAddress } = useReceiveRequests(walletId)
  const now = useNow()
  const [activeModal, setActiveModal] = useState<MasternodeDetailModal | null>(null)
  const [dissolveRegularOpen, setDissolveRegularOpen] = useState(false)
  const [removeKeyRole, setRemoveKeyRole] = useState<MasternodeKeyRole | null>(null)
  const [chartPeriod, setChartPeriod] = useState<NodeHistoryPeriod>(DEFAULT_NODE_HISTORY_PERIOD)
  const visibleNode = nodes.find(candidate => candidate.proTxHash === proTxHash) ?? null
  const rawNode = visibleNode ?? allNodes.find(candidate => candidate.proTxHash === proTxHash) ?? null
  const dissolved = rawNode !== null && (
    rawNode.status === DISSOLVED_MASTERNODE_STATUS
    || isHistoryDissolved(history)
    || visibleNode === null
  )
  const node = useMemo(
    () => (rawNode !== null && dissolved && rawNode.status !== DISSOLVED_MASTERNODE_STATUS
      ? { ...rawNode, status: DISSOLVED_MASTERNODE_STATUS }
      : rawNode),
    [rawNode, dissolved],
  )
  const matchedImportedKeys = useMemo(
    () => (node == null ? [] : nodeImportedKeys(node, importedKeys)),
    [node, importedKeys],
  )
  const removeModalKeys = useMemo(
    () => (removeKeyRole == null ? matchedImportedKeys : importedKeysForRole(matchedImportedKeys, removeKeyRole)),
    [matchedImportedKeys, removeKeyRole],
  )

  if (node === null) {
    return (
      <div className={'pt-2'}>
        <PageHeader title={NODE_DETAIL_COPY.typeTitle} onBack={onBack} backLabel={PAGE_HEADERS.masternodeDetail.back} />
        {loading && !discovered ? (
          <ListSkeleton rows={3} rowClassName={'h-[4.25rem] rounded-[.875rem]'} />
        ) : (
          <div className={SURFACE_PANEL}>
            <NoResults
              tone={err == null ? undefined : NoResultsTone.Error}
              noResults={err ?? NODE_DETAIL_COPY.unknownNode}
              action={err == null
                ? <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={onBack}>{NODE_DETAIL_COPY.back}</Button>
                : <RetryButton onRetry={() => refreshMasternodes(walletId)} />}
            />
          </div>
        )}
      </div>
    )
  }

  const shared = isSharedNode(node)
  const payeeAddress = shared ? null : node.payeeAddress
  const summary = shared ? calculateShareSummary(node.shares, walletAddresses) : null
  const pendingRegistration = node.status === REGISTERING_MASTERNODE_STATUS
  const pendingDissolution = node.status === DISSOLVING_MASTERNODE_STATUS
  const pendingDissolve = pendingDissolution ? findPendingDissolve(walletId, node.proTxHash) : null
  const status = masternodeStatus(node.status)
  const typeBadge = masternodeType(node.type)
  const isEvo = node.type === EVO_MASTERNODE_TYPE
  const serviceLabel = formatServiceAddress(node.serviceAddress)
  const hasAssignedService = serviceLabel !== NODE_DETAIL_COPY.unassignedService
  const resolvedLastPayout = resolveLastPayout(node, history)
  const lastPaidAgo = pendingRegistration || resolvedLastPayout.time == null
    ? null
    : formatAgo(resolvedLastPayout.time * UNIX_SECOND_MS, now)
  const canUpdateRegistrar = canUpdateNodeRegistrar(node, walletAddresses)
  const registrarDisabledReason = updateRegistrarDisabledReason(node, walletAddresses)
  const canUpdateService = canUpdateNodeService(node)
  const serviceDisabledReason = updateServiceDisabledReason(node)
  const canRevoke = canRevokeNode(node)
  const revokeDisabledReason = revokeNodeDisabledReason(node)
  const canDissolve = canDissolveSharedNode(node, walletAddresses)
  const dissolveDisabledReason = dissolveSharedNodeDisabledReason(node, walletAddresses)
  const canDissolveRegular = canDissolveRegularNode(node, walletAddresses)
  const dissolveRegularDisabledReason = dissolveRegularNodeDisabledReason(node, walletAddresses)
  const collateralDisplay = nodeDetailCollateralDisplay(node)
  const collateralAddress = collateralDisplay.kind === 'address' ? collateralDisplay.primary : null
  const collateralOutpoint = collateralDisplay.kind === 'outpoint' ? collateralDisplay.primary : collateralDisplay.outpoint

  const identifierRows: NodeIdentifierRow[] = [
    {
      key: 'proTxHash',
      icon: <DocumentIcon size={14} color={'currentColor'} />,
      label: NODE_DETAIL_COPY.proTxHash,
      value: node.proTxHash,
      explorerUrl: network ? transactionUrl(node.proTxHash, network) : undefined,
    },
    {
      key: 'payout',
      icon: <WalletIcon size={14} color={'currentColor'} />,
      label: NODE_DETAIL_COPY.payoutAddress,
      value: payeeAddress,
      explorerUrl: network && payeeAddress ? addressUrl(payeeAddress, network) : undefined,
      fallback: shared ? NODE_DETAIL_COPY.sharedPayoutValue : NODE_DETAIL_COPY.pendingIndex,
    },
    ...(collateralDisplay.kind !== 'outpoint' ? [{
      key: 'collateralAddress',
      icon: <BoxIcon size={14} color={'currentColor'} />,
      label: collateralDisplay.kind === 'shared' ? NODE_DETAIL_COPY.collateral : NODE_DETAIL_COPY.collateralAddress,
      value: collateralAddress,
      explorerUrl: network && collateralAddress ? addressUrl(collateralAddress, network) : undefined,
      fallback: collateralDisplay.primary,
    }] : []),
    ...(collateralOutpoint != null ? [{
      key: 'collateralOutpoint',
      icon: <DocumentIcon size={14} color={'currentColor'} />,
      label: NODE_DETAIL_COPY.collateralOutpoint,
      value: collateralOutpoint,
      explorerUrl: network && node.collateralTxid ? transactionUrl(node.collateralTxid, network) : undefined,
    }] : []),
    ...(!shared ? [{
      key: 'owner',
      icon: <ContactsIcon size={14} color={'currentColor'} />,
      label: NODE_DETAIL_COPY.ownerAddress,
      badge: pendingRegistration ? undefined : keyOriginBadge(node, 'owner', walletAddresses),
      value: node.ownerAddress,
      explorerUrl: network && node.ownerAddress ? addressUrl(node.ownerAddress, network) : undefined,
      fallback: NODE_DETAIL_COPY.pendingIndex,
    }] : []),
    {
      key: 'voting',
      icon: <SignIcon size={14} color={'currentColor'} />,
      label: NODE_DETAIL_COPY.votingAddress,
      badge: pendingRegistration ? undefined : keyOriginBadge(node, 'voting', walletAddresses),
      value: node.votingAddress || null,
      explorerUrl: network && node.votingAddress ? addressUrl(node.votingAddress, network) : undefined,
      fallback: NODE_DETAIL_COPY.pendingIndex,
    },
    {
      key: 'operator',
      icon: <KeyIcon size={14} color={'currentColor'} />,
      label: NODE_DETAIL_COPY.operatorPublicKey,
      badge: pendingRegistration ? undefined : keyOriginBadge(node, 'operator'),
      value: node.operatorPublicKey || null,
      fallback: NODE_DETAIL_COPY.pendingIndex,
    },
    ...(isEvo && node.platformNodeId != null ? [{
      key: 'platformNodeId',
      icon: <ServerIcon size={14} color={'currentColor'} />,
      label: NODE_DETAIL_COPY.platformNodeId,
      value: node.platformNodeId,
    }] : []),
  ]

  const lastPaidValue = resolvedLastPayout.blockHeight != null
    ? formatBlockHeight(resolvedLastPayout.blockHeight)
    : node.lastPaidBlock === 0
      ? NODE_DETAIL_COPY.neverPaid
      : NODE_DETAIL_COPY.unavailable

  const openRemoveImportedKey = (role: MasternodeKeyRole): void => {
    setRemoveKeyRole(role)
    setActiveModal(MasternodeDetailModal.RemoveImportedKeys)
  }

  return (
    <>
      <PageHeader
        icon={<MasternodeTypeIcon type={node.type} size={'md'} />}
        title={nodeCardTitle(node, labelsByAddress, walletAddresses)}
        subtitle={hasAssignedService ? (
          <span className={'inline-flex items-center gap-1.5 tabular-nums'}>
            <CountryFlag code={node.countryCode} size={'sm'} />
            <span>{serviceLabel}</span>
            <CopyButton text={serviceLabel} label={NODE_DETAIL_COPY.copyService} className={'[&_svg]:opacity-90!'} />
          </span>
        ) : serviceLabel}
        onBack={onBack}
        backLabel={PAGE_HEADERS.masternodeDetail.back}
        titleAddon={(
          <>
            {shared && (
              <CustomBadge
                variant={'accent'}
                size={'xs'}
                text={sharedOwnershipBadgeText(summary)}
                className={'shrink-0'}
              />
            )}
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </>
        )}
        actions={(
          <div className={'flex flex-wrap items-center gap-2'}>
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'primary-light'}
              disabled={!canUpdateRegistrar}
              title={registrarDisabledReason}
              onClick={() => setActiveModal(MasternodeDetailModal.UpdateRegistrar)}
              className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
            >
              <EditIcon size={12} color={'currentColor'} />
              {NODE_DETAIL_COPY.updateRegistrar}
            </Button>
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'primary-light'}
              disabled={!canUpdateService}
              title={serviceDisabledReason}
              onClick={() => setActiveModal(MasternodeDetailModal.UpdateService)}
              className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
            >
              <WebIcon size={12} color={'currentColor'} />
              {NODE_DETAIL_COPY.updateService}
            </Button>
            {shared ? (
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'danger-light'}
                disabled={!canDissolve}
                title={dissolveDisabledReason}
                onClick={() => setActiveModal(MasternodeDetailModal.DissolveShared)}
                className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
              >
                <TurnOffIcon size={12} color={'currentColor'} />
                {NODE_DETAIL_COPY.dissolve}
              </Button>
            ) : (
              <>
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'danger-light'}
                  disabled={!canRevoke}
                  title={revokeDisabledReason}
                  onClick={() => setActiveModal(MasternodeDetailModal.Revoke)}
                  className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
                >
                  <TurnOffIcon size={12} color={'currentColor'} />
                  {NODE_DETAIL_COPY.revoke}
                </Button>
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'danger-light'}
                  disabled={!canDissolveRegular}
                  title={dissolveRegularDisabledReason}
                  onClick={() => setDissolveRegularOpen(true)}
                  className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
                >
                  <TurnOffIcon size={12} color={'currentColor'} />
                  {NODE_DETAIL_COPY.dissolve}
                </Button>
              </>
            )}
          </div>
        )}
      />

      <div className={'flex flex-col gap-4'}>
        {dissolved && (
          <Alert
            tone={AlertTone.Warning}
            icon={<InfoCircleIcon size={16} color={'currentColor'} />}
            title={NODE_DETAIL_COPY.dissolvedNoticeTitle}
            description={NODE_DETAIL_COPY.dissolvedNoticeDescription}
          />
        )}
        {pendingRegistration && (
          <Alert
            tone={AlertTone.Info}
            icon={<InfoCircleIcon size={16} color={'currentColor'} />}
            title={NODE_DETAIL_COPY.pendingRegistrationNoticeTitle}
            description={NODE_DETAIL_COPY.pendingRegistrationNoticeDescription}
          />
        )}
        {pendingDissolution && (
          <Alert
            tone={AlertTone.Warning}
            icon={<InfoCircleIcon size={16} color={'currentColor'} />}
            title={NODE_DETAIL_COPY.pendingDissolutionNoticeTitle}
            description={NODE_DETAIL_COPY.pendingDissolutionNoticeDescription}
            actions={pendingDissolve != null && network != null ? (
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'primary-light'}
                onClick={() => openExternal(transactionUrl(pendingDissolve.txid, network))}
                className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
              >
                <ExternalLinkIcon size={12} color={'currentColor'} />
                {NODE_DETAIL_COPY.viewDissolutionTx}
              </Button>
            ) : undefined}
          />
        )}

        <NodeKpiGrid
          node={node}
          history={history}
          historyLoading={historyLoading}
          stats={stats}
          statsLoading={statsLoading}
          now={now}
          walletAddresses={walletAddresses}
        />

        <div className={'flex flex-col gap-3'}>
          <div className={'flex flex-wrap items-center justify-between gap-3 px-1'}>
            <DashboardHeading as={'h2'}>{NODE_CHARTS_COPY.sectionTitle}</DashboardHeading>
            <SegmentedControl
              options={NODE_HISTORY_PERIOD_OPTIONS}
              value={chartPeriod}
              onChange={setChartPeriod}
              appearance={SegmentedControlAppearance.Boxed}
              ariaLabel={NODE_CHARTS_COPY.periodAriaLabel}
            />
          </div>
          <div className={'grid grid-cols-1 gap-4 lg:grid-cols-2'}>
            <NodePayoutsChart history={history} loading={historyLoading} period={chartPeriod} />
            <NodeCumulativeYieldChart
              node={node}
              history={history}
              loading={historyLoading}
              period={chartPeriod}
              walletAddresses={walletAddresses}
            />
          </div>
        </div>

        <div className={TRANSACTION_DETAIL_CARD_CLASS}>
          <div className={'flex flex-col gap-3'}>
            {identifierRows.map(({ explorerUrl, ...row }) => {
              const rowRole = KEY_ROW_ROLES[row.key]
              const isImportedBadge = row.badge?.text === NODE_DETAIL_COPY.importedKeyBadge
                || row.badge?.text === NODE_DETAIL_COPY.importedWatchOnlyBadge
              const showInlineRemove = rowRole != null
                && isImportedBadge
                && importedKeysForRole(matchedImportedKeys, rowRole).length > 0
              const removeTooltip = rowRole != null ? inlineRemoveKeyTooltip(rowRole) : ''

              return (
                <div key={row.key} className={NODE_DETAIL_ROW_CLASS}>
                  <span className={ICON_CHIP}>{row.icon}</span>
                  <Text size={14} weight={'medium'} color={'brand'} className={'shrink-0'}>{row.label}</Text>
                  {row.badge && <CustomBadge {...row.badge} className={'shrink-0'} />}
                  {showInlineRemove && rowRole != null && (
                    <Tooltip label={removeTooltip}>
                      <button
                        type={'button'}
                        onClick={() => openRemoveImportedKey(rowRole)}
                        title={removeTooltip}
                        aria-label={removeTooltip}
                        className={NODE_DETAIL_INLINE_REMOVE_BUTTON_CLASS}
                      >
                        <DeleteIcon size={11} color={'currentColor'} />
                      </button>
                    </Tooltip>
                  )}
                  {row.value != null ? (
                    <>
                      <HighlightedIdentifier className={'min-w-0 font-medium! break-all'}>{row.value}</HighlightedIdentifier>
                      <CopyButton text={row.value} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
                      {explorerUrl && (
                        <button
                          type={'button'}
                          onClick={() => openExternal(explorerUrl)}
                          title={ADDRESS_ROW_EXPLORER_LABEL}
                          aria-label={`${ADDRESS_ROW_EXPLORER_LABEL} (${row.label})`}
                          className={ADDRESS_ROW_ICON_BUTTON_CLASS}
                        >
                          <ExternalLinkIcon size={10} color={'currentColor'} className={'dash-text-default opacity-50'} />
                        </button>
                      )}
                    </>
                  ) : (
                    <Text size={14} weight={'medium'} color={'brand'} opacity={50}>{row.fallback}</Text>
                  )}
                </div>
              )
            })}
          </div>
          <div className={'grid grid-cols-1 gap-3 lg:grid-cols-2 lg:[&>:last-child]:col-span-2'}>
            <DetailToken
              icon={<ServerIcon size={14} color={'currentColor'} className={NODE_DETAIL_ICON_CLASS} />}
              label={NODE_DETAIL_COPY.type}
              value={<Text size={14} weight={'extrabold'} color={'brand'}>{typeBadge.text}</Text>}
              subValue={shared ? NODE_DETAIL_COPY.sharedRegistration : NODE_DETAIL_COPY.soloRegistration}
            />
            <DetailToken
              icon={<CheckIcon size={14} color={'currentColor'} className={NODE_DETAIL_ICON_CLASS} />}
              label={NODE_DETAIL_COPY.status}
              value={<Text size={14} weight={'extrabold'} color={'brand'}>{status.label}</Text>}
              subValue={node.posePenaltyScore != null ? `${NODE_DETAIL_COPY.pose} ${node.posePenaltyScore}` : undefined}
            />
            <DetailToken
              icon={<WebIcon size={14} color={'currentColor'} className={NODE_DETAIL_ICON_CLASS} />}
              label={NODE_DETAIL_COPY.service}
              value={(
                <div className={'flex items-center gap-1.5'}>
                  {hasAssignedService && <CountryFlag code={node.countryCode} size={'sm'} />}
                  <Text size={14} weight={'medium'} color={'brand'} className={'tabular-nums'}>{serviceLabel}</Text>
                  {hasAssignedService && (
                    <CopyButton text={serviceLabel} label={NODE_DETAIL_COPY.copyService} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
                  )}
                </div>
              )}
              subValue={isEvo && node.platformP2PPort != null && node.platformHttpPort != null
                ? `${NODE_DETAIL_COPY.platformPorts} ${node.platformP2PPort} / ${node.platformHttpPort}`
                : undefined}
            />
            <DetailToken
              icon={<KeyIcon size={14} color={'currentColor'} className={NODE_DETAIL_ICON_CLASS} />}
              label={NODE_DETAIL_COPY.votingKey}
              value={<Text size={14} weight={'medium'} color={'brand'}>{pendingRegistration ? NODE_DETAIL_COPY.pendingIndex : nodeVotingAccessLabel(node, walletAddresses)}</Text>}
            />
            <DetailToken
              icon={<CalendarIconHighlighted size={14} color={'currentColor'} className={NODE_DETAIL_ICON_CLASS} />}
              label={NODE_DETAIL_COPY.lastPaid}
              value={(
                <Text size={14} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                  {lastPaidValue}
                </Text>
              )}
              subValue={[
                lastPaidAgo,
                node.registeredHeight != null
                  ? `${NODE_DETAIL_COPY.registeredHeight} ${formatBlockHeight(node.registeredHeight)}`
                  : null,
              ].filter(Boolean).join(MASTERNODE_META_SEPARATOR) || undefined}
            />
          </div>
        </div>
        {shared && <NodeSharesCard node={node} walletAddresses={walletAddresses} />}
        <NodeHistorySection history={history} loading={historyLoading} network={network ?? undefined} />
      </div>

      {activeModal === MasternodeDetailModal.UpdateRegistrar && (
        <UpdateRegistrarModal
          walletId={walletId}
          node={node}
          open
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === MasternodeDetailModal.UpdateService && (
        <UpdateServiceModal
          walletId={walletId}
          node={node}
          open
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === MasternodeDetailModal.DissolveShared && shared && (
        <DissolveSharedMasternodeModal
          walletId={walletId}
          node={node}
          labelsByAddress={labelsByAddress}
          walletAddresses={walletAddresses}
          open
          onClose={() => setActiveModal(null)}
          onDissolved={onBack}
        />
      )}
      {dissolveRegularOpen && !shared && (
        <DissolveRegularMasternodeModal
          walletId={walletId}
          node={node}
          labelsByAddress={labelsByAddress}
          walletAddresses={walletAddresses}
          open
          onClose={() => setDissolveRegularOpen(false)}
          onDissolved={onBack}
        />
      )}
      {activeModal === MasternodeDetailModal.Revoke && (
        <RevokeMasternodeModal
          walletId={walletId}
          node={node}
          open
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === MasternodeDetailModal.RemoveImportedKeys && removeModalKeys.length > 0 && (
        <RemoveImportedKeysModal
          walletId={walletId}
          node={node}
          matchedKeys={removeModalKeys}
          open
          onClose={() => {
            setActiveModal(null)
            setRemoveKeyRole(null)
          }}
          onNodeRemoved={onBack}
        />
      )}
    </>
  )
}
