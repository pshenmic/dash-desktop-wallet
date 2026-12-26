import { useMemo } from 'react'
import { API } from '@renderer/api'
import type { MasternodeUpdateResult } from '@renderer/api/types'
import { HighlightedIdentifier, InfoCircleIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import SignedActionModal from '@renderer/components/modal/SignedActionModal'
import CopyButton from '@renderer/components/ui/CopyButton'
import { DASH_UNIT } from '@renderer/constants/balance'
import { MASTERNODE_LIST_COPY, REGISTER_MASTERNODE_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTER_WIZARD_PANEL_CLASSES } from '@renderer/constants/masternodeRegistration'
import { DISSOLVE_SHARED_COPY } from '@renderer/constants/sharedDissolve'
import { useAuth } from '@renderer/contexts/AuthContext'
import { ModalSize } from '@renderer/enums/ModalSize'
import { refreshMasternodes } from '@renderer/hooks/useMasternodes'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type { DissolveSharedMasternodeModalProps } from '@renderer/types/SharedDissolve'
import { davToDash } from '@renderer/utils/balance'
import { transactionUrl } from '@renderer/utils/explorer'
import {
  formatSharePercent,
  formatStakeDashLabel,
  nodeCardTitle,
  nodeCollateralDisplay,
} from '@renderer/utils/masternodeNodes'
import { recordPendingDissolve, resolveActingShare } from '@renderer/utils/sharedDissolve'
import MasternodeTypeIcon from '../nodes/MasternodeTypeIcon'

export default function DissolveSharedMasternodeModal({
  walletId,
  node,
  labelsByAddress,
  walletAddresses,
  open,
  onClose,
  onDissolved,
}: DissolveSharedMasternodeModalProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? null
  const actingShare = useMemo(
    () => resolveActingShare(node, walletAddresses),
    [node, walletAddresses],
  )
  const title = nodeCardTitle(node, labelsByAddress, walletAddresses)

  const run = async (password: string): Promise<MasternodeUpdateResult> => {
    const result = await API.dissolveSharedMasternode(walletId, node.proTxHash, password)
    recordPendingDissolve(walletId, {
      proTxHash: node.proTxHash,
      txid: result.txid,
      createdAt: Date.now(),
    })
    void refreshMasternodes(walletId)
    void refreshBalance(walletId)
    return result
  }

  const summary = (
    <div className={'flex flex-col gap-3'}>
      <div className={REGISTER_WIZARD_PANEL_CLASSES.reviewCard}>
        <div className={'flex items-center justify-between gap-3'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
            {DISSOLVE_SHARED_COPY.typeLabel}
          </Text>
          <div className={'flex min-w-0 items-center gap-2'}>
            <MasternodeTypeIcon type={node.type} size={'sm'} />
            <Text size={12} weight={'extrabold'} color={'brand'} className={'truncate'}>
              {title}
            </Text>
            <span className={REGISTER_WIZARD_PANEL_CLASSES.pillBadge}>
              {DISSOLVE_SHARED_COPY.sharedBadge}
            </span>
          </div>
        </div>

        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />

        {actingShare != null ? (
          <div className={'flex items-center justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {DISSOLVE_SHARED_COPY.yourShareLabel}
            </Text>
            <div className={'flex items-center gap-2'}>
              <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                {formatStakeDashLabel(actingShare.amountDuffs)}
              </Text>
              <span className={REGISTER_WIZARD_PANEL_CLASSES.pillBadge}>
                {formatSharePercent(actingShare.ratio)}
              </span>
            </div>
          </div>
        ) : (
          <div className={'flex items-center justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {DISSOLVE_SHARED_COPY.collateralLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {nodeCollateralDisplay(node.type)}
            </Text>
          </div>
        )}

        {actingShare != null && (
          <>
            <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
            <div className={'flex items-start justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0 pt-0.5'}>
                {DISSOLVE_SHARED_COPY.shareOwnerLabel}
              </Text>
              <div className={'flex min-w-0 items-center gap-1.5'}>
                <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                  {actingShare.ownerAddress}
                </HighlightedIdentifier>
                <CopyButton text={actingShare.ownerAddress} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
              </div>
            </div>
          </>
        )}

        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />

        <div className={'flex items-start justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0 pt-0.5'}>
            {DISSOLVE_SHARED_COPY.proTxHashLabel}
          </Text>
          <div className={'flex min-w-0 items-center gap-1.5'}>
            <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
              {node.proTxHash}
            </HighlightedIdentifier>
            <CopyButton text={node.proTxHash} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
          </div>
        </div>
      </div>

      <div className={'flex items-start gap-2 px-1 text-[0.6875rem] font-medium leading-[1.35] text-dash-primary-dark-blue/48 dark:text-white/48'}>
        <InfoCircleIcon size={13} color={'currentColor'} className={'mt-px shrink-0 opacity-75'} />
        <span>{DISSOLVE_SHARED_COPY.feeNote}</span>
      </div>
    </div>
  )

  return (
    <SignedActionModal<MasternodeUpdateResult>
      open={open}
      onClose={onClose}
      onDone={onDissolved}
      title={DISSOLVE_SHARED_COPY.title}
      description={DISSOLVE_SHARED_COPY.description}
      size={ModalSize.Md}
      summary={summary}
      confirmLabel={DISSOLVE_SHARED_COPY.confirm}
      inlineErrors
      pendingLabel={DISSOLVE_SHARED_COPY.pending}
      run={run}
      renderDone={result => ({
        headline: DISSOLVE_SHARED_COPY.doneHeadline,
        note: DISSOLVE_SHARED_COPY.doneNote,
        details: [
          { label: REGISTER_MASTERNODE_COPY.networkFee, value: `${davToDash(result.fee)} ${DASH_UNIT}` },
          { label: REGISTER_MASTERNODE_COPY.peersAcked, value: String(result.peersAcked) },
        ],
        hash: {
          value: result.txid,
          label: DISSOLVE_SHARED_COPY.txidLabel,
          explorerUrl: network == null ? null : transactionUrl(result.txid, network),
        },
      })}
    />
  )
}
