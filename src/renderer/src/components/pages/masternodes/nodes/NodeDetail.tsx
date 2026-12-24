import { useMemo, useState } from 'react'
import { API } from '@renderer/api'
import { Button, DeleteIcon, ExternalLinkIcon, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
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
import DetailToken from '@renderer/components/pages/transactions/TransactionDetailToken'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import NoResults from '@renderer/components/ui/NoResults'
import PageHeader from '@renderer/components/ui/PageHeader'
import RetryButton from '@renderer/components/ui/RetryButton'
import StatusPill from '@renderer/components/ui/StatusPill'
import { ADDRESS_ROW_EXPLORER_LABEL, ADDRESS_ROW_ICON_BUTTON_CLASS } from '@renderer/constants/addressRow'
import {
  DISSOLVING_MASTERNODE_STATUS,
  EVO_MASTERNODE_TYPE,
  REGISTERING_MASTERNODE_STATUS,
} from '@renderer/constants/masternodes'
import {
  KEY_ROTATION_COPY,
  WATCH_MASTERNODE_COPY,
} from '@renderer/constants/masternodeEnhancements'
import {
  MASTERNODE_META_SEPARATOR,
  NODE_DETAIL_COPY,
  NODE_DETAIL_ICON_CLASS,
  NODE_DETAIL_ROW_CLASS,
  REMOVE_IMPORTED_KEYS_COPY,
} from '@renderer/constants/masternodeNodes'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { ICON_CHIP, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { TRANSACTION_DETAIL_CARD_CLASS } from '@renderer/constants/transactionsPage'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { MasternodeDetailModal } from '@renderer/enums/Masternodes'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { refreshMasternodes, useImportedMasternodeKeys, useMasternodes } from '@renderer/hooks/useMasternodes'
import { useMasternodeRewards } from '@renderer/hooks/useMasternodeRewards'
import { useNow } from '@renderer/hooks/useNow'
import { useReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import type { NodeDetailProps, NodeIdentifierRow } from '@renderer/types/MasternodeScreens'
import { addressUrl, openExternal, transactionUrl } from '@renderer/utils/explorer'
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
  nodeLastPaidAgo,
  nodeVotingAccessLabel,
  revokeNodeDisabledReason,
  sharedOwnershipBadgeText,
  updateRegistrarDisabledReason,
  updateServiceDisabledReason,
} from '@renderer/utils/masternodeNodes'
import {
  canDissolveSharedNode,
  dissolveSharedNodeDisabledReason,
  findPendingDissolve,
} from '@renderer/utils/sharedDissolve'
import DissolveSharedMasternodeModal from '../shared/DissolveSharedMasternodeModal'
import SharedMaintenanceCard from '../shared/SharedMaintenanceCard'
import KeyRotationModal from './KeyRotationModal'
import MasternodeTypeIcon from './MasternodeTypeIcon'
import NodeSharesCard from './NodeSharesCard'
import RemoveImportedKeysModal from './RemoveImportedKeysModal'
import RevokeMasternodeModal from './RevokeMasternodeModal'
import RewardsHistoryCard from './RewardsHistoryCard'
import UpdateRegistrarModal from './UpdateRegistrarModal'
import UpdateServiceModal from './UpdateServiceModal'
import WithdrawAllRewardsModal from './WithdrawAllRewardsModal'

export default function NodeDetail({ walletId, proTxHash, onBack }: NodeDetailProps): React.JSX.Element {
  const network = useAuth().status?.network
  const { nodes, discovered, loading, err } = useMasternodes(walletId)
  const { summary: rewardsSummary } = useMasternodeRewards(walletId)
  const { importedKeys } = useImportedMasternodeKeys(walletId)
  const walletAddresses = useWalletAddressSet(walletId)
  const { labelsByAddress } = useReceiveRequests(walletId)
  const now = useNow()
  const [activeModal, setActiveModal] = useState<MasternodeDetailModal | null>(null)
  const [removingWatch, setRemovingWatch] = useState(false)
  const node = nodes.find(candidate => candidate.proTxHash === proTxHash) ?? null
  const rewardItem = useMemo(
    () => rewardsSummary.items.find(item => item.proTxHash.toLowerCase() === proTxHash.toLowerCase()) ?? null,
    [rewardsSummary.items, proTxHash],
  )
  const matchedImportedKeys = useMemo(
    () => (node == null ? [] : nodeImportedKeys(node, importedKeys)),
    [node, importedKeys],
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
  const summary = shared ? calculateShareSummary(node.shares, walletAddresses) : null
  const pendingRegistration = node.status === REGISTERING_MASTERNODE_STATUS
  const pendingDissolution = node.status === DISSOLVING_MASTERNODE_STATUS
  const pendingDissolve = pendingDissolution ? findPendingDissolve(walletId, node.proTxHash) : null
  const status = masternodeStatus(node.status)
  const typeBadge = masternodeType(node.type)
  const isEvo = node.type === EVO_MASTERNODE_TYPE
  const serviceLabel = formatServiceAddress(node.serviceAddress)
  const hasAssignedService = serviceLabel !== NODE_DETAIL_COPY.unassignedService
  const lastPaidAgo = nodeLastPaidAgo(node, now)
  const canUpdateRegistrar = canUpdateNodeRegistrar(node, walletAddresses)
  const registrarDisabledReason = updateRegistrarDisabledReason(node, walletAddresses)
  const canUpdateService = canUpdateNodeService(node)
  const serviceDisabledReason = updateServiceDisabledReason(node)
  const canRevoke = canRevokeNode(node)
  const revokeDisabledReason = revokeNodeDisabledReason(node)
  const canDissolve = canDissolveSharedNode(node, walletAddresses)
  const dissolveDisabledReason = dissolveSharedNodeDisabledReason(node, walletAddresses)
  const isWatchOnly = node.isWatchOnly === true
  const handleRemoveWatch = async (): Promise<void> => {
    setRemovingWatch(true)
    try {
      await API.removeWatchedMasternode(walletId, node.proTxHash)
      void refreshMasternodes(walletId)
      onBack()
    } finally {
      setRemovingWatch(false)
    }
  }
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
      value: node.payeeAddress,
      explorerUrl: network && node.payeeAddress ? addressUrl(node.payeeAddress, network) : undefined,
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

  const lastPaidValue = node.lastPaidBlock == null
    ? NODE_DETAIL_COPY.unavailable
    : node.lastPaidBlock <= 0
      ? NODE_DETAIL_COPY.neverPaid
      : formatBlockHeight(node.lastPaidBlock)

  return (
    <>
      <PageHeader
        icon={<MasternodeTypeIcon type={node.type} size={'md'} />}
        title={nodeCardTitle(node, labelsByAddress, walletAddresses)}
        subtitle={hasAssignedService ? (
          <span className={'inline-flex items-center gap-1.5 tabular-nums'}>
            <span>{serviceLabel}</span>
            <CopyButton text={serviceLabel} label={NODE_DETAIL_COPY.copyService} className={'[&_svg]:opacity-90!'} />
          </span>
        ) : serviceLabel}
        onBack={onBack}
        backLabel={PAGE_HEADERS.masternodeDetail.back}
        titleAddon={(
          <>
            {isWatchOnly && (
              <CustomBadge
                variant={'muted'}
                size={'xs'}
                text={WATCH_MASTERNODE_COPY.badge}
                className={'shrink-0'}
              />
            )}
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
            {isWatchOnly && (
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'danger-light'}
                disabled={removingWatch}
                onClick={() => { void handleRemoveWatch() }}
                className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
              >
                <DeleteIcon size={12} color={'currentColor'} />
                {removingWatch ? WATCH_MASTERNODE_COPY.removingButton : WATCH_MASTERNODE_COPY.removeButton}
              </Button>
            )}
            {!isWatchOnly && !shared && (
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'primary-light'}
                disabled={!canUpdateRegistrar}
                title={registrarDisabledReason}
                onClick={() => setActiveModal(MasternodeDetailModal.RotateKeys)}
                className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
              >
                <KeyIcon size={12} color={'currentColor'} />
                {KEY_ROTATION_COPY.trigger}
              </Button>
            )}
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
            )}
            {matchedImportedKeys.length > 0 && (
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'danger-light'}
                onClick={() => setActiveModal(MasternodeDetailModal.RemoveImportedKeys)}
                className={'inline-flex items-center gap-1.5 rounded-[.75rem]'}
              >
                <DeleteIcon size={12} color={'currentColor'} />
                {matchedImportedKeys.length > 1 ? REMOVE_IMPORTED_KEYS_COPY.triggerPlural : REMOVE_IMPORTED_KEYS_COPY.triggerSingle}
              </Button>
            )}
          </div>
        )}
      />

      <div className={'flex flex-col gap-4'}>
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
        <div className={TRANSACTION_DETAIL_CARD_CLASS}>
          <div className={'flex flex-col gap-3'}>
            {identifierRows.map(({ explorerUrl, ...row }) => (
              <div key={row.key} className={NODE_DETAIL_ROW_CLASS}>
                <span className={ICON_CHIP}>{row.icon}</span>
                <Text size={14} weight={'medium'} color={'brand'} className={'shrink-0'}>{row.label}</Text>
                {row.badge && <CustomBadge {...row.badge} className={'shrink-0'} />}
                {row.value != null ? (
                  <>
                    <HighlightedIdentifier className={'min-w-0 font-medium!'}>{row.value}</HighlightedIdentifier>
                    <CopyButton text={row.value} className={'shrink-0'} />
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
            ))}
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
                  <Text size={14} weight={'medium'} color={'brand'} className={'tabular-nums'}>{serviceLabel}</Text>
                  {hasAssignedService && (
                    <CopyButton text={serviceLabel} label={NODE_DETAIL_COPY.copyService} className={'shrink-0'} />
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
        {isEvo && (
          <RewardsHistoryCard
            walletId={walletId}
            node={node}
            rewardItem={rewardItem}
            onWithdraw={() => setActiveModal(MasternodeDetailModal.WithdrawRewards)}
          />
        )}
        {shared && <NodeSharesCard node={node} walletAddresses={walletAddresses} />}
        {shared && <SharedMaintenanceCard walletId={walletId} node={node} />}
      </div>

      {activeModal === MasternodeDetailModal.RotateKeys && (
        <KeyRotationModal
          walletId={walletId}
          node={node}
          open
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === MasternodeDetailModal.WithdrawRewards && (
        <WithdrawAllRewardsModal
          walletId={walletId}
          open
          onClose={() => setActiveModal(null)}
          summary={rewardsSummary}
          preselectedProTxHash={node.proTxHash}
        />
      )}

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
      {activeModal === MasternodeDetailModal.Revoke && (
        <RevokeMasternodeModal
          walletId={walletId}
          node={node}
          open
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === MasternodeDetailModal.RemoveImportedKeys && matchedImportedKeys.length > 0 && (
        <RemoveImportedKeysModal
          walletId={walletId}
          node={node}
          matchedKeys={matchedImportedKeys}
          open
          onClose={() => setActiveModal(null)}
          onNodeRemoved={onBack}
        />
      )}
    </>
  )
}
