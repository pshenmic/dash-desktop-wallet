import { useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { MasternodeUpdateResult } from '@renderer/api/types'
import { HighlightedIdentifier, InfoCircleIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import SignedActionModal from '@renderer/components/modal/SignedActionModal'
import RecipientInput from '@renderer/components/pages/transfer/RecipientInput'
import Alert from '@renderer/components/ui/Alert'
import Checkbox from '@renderer/components/ui/Checkbox'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  MASTERNODE_PAYOUT_RECIPIENT_COPY,
  MASTERNODE_VOTING_RECIPIENT_COPY,
  MASTERNODE_YOUR_ADDRESSES_HEADING,
} from '@renderer/constants/masternodeAddresses'
import {
  PAYOUT_CHOICE_OPTIONS,
  REGISTER_MASTERNODE_COPY,
  REGISTRAR_KEY_CHOICE_OPTIONS,
  UPDATE_REGISTRAR_COPY,
} from '@renderer/constants/masternodeNodes'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { PayoutChoiceKind, RegistrarKeyChoiceKind } from '@renderer/enums/Masternodes'
import { refreshMasternodes } from '@renderer/hooks/useMasternodes'
import { useWalletAddressOptions } from '@renderer/hooks/useWalletAddressOptions'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type { UpdateRegistrarModalProps } from '@renderer/types/MasternodeNodes'
import { isValidDashAddress, isValidDashChangeAddress } from '@renderer/utils/address'
import { davToDash } from '@renderer/utils/balance'
import { transactionUrl } from '@renderer/utils/explorer'
import { isValidBlsPublicKey, resolveRegistrarUpdateDraft } from '@renderer/utils/masternodeActions'
import { isBannedMasternode } from '@renderer/utils/masternodeNodes'
import MasternodeFieldInput from './MasternodeFieldInput'

export default function UpdateRegistrarModal({
  walletId,
  node,
  open,
  onClose,
}: UpdateRegistrarModalProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? null
  const {
    options: addressOptions,
    badgeFor,
    loading: addressesLoading,
    err: addressesError,
    retry: retryAddresses,
  } = useWalletAddressOptions(open ? walletId : undefined)

  const currentOperatorIsWalletKey = node.operatorKeyIndex != null
  const currentVotingIsWalletKey = node.votingKeyIndex != null

  const [payoutAddress, setPayoutAddress] = useState(node.payeeAddress ?? '')
  const [payoutTouched, setPayoutTouched] = useState(false)
  const [customOperatorKey, setCustomOperatorKey] = useState(!currentOperatorIsWalletKey)
  const [operatorPublicKey, setOperatorPublicKey] = useState(currentOperatorIsWalletKey ? '' : node.operatorPublicKey)
  const [customVotingAddress, setCustomVotingAddress] = useState(!currentVotingIsWalletKey)
  const [votingAddress, setVotingAddress] = useState(currentVotingIsWalletKey ? '' : node.votingAddress)

  const resetKey = open ? node.proTxHash : null
  const [seenResetKey, setSeenResetKey] = useState<string | null>(resetKey)
  if (resetKey !== seenResetKey) {
    setSeenResetKey(resetKey)
    if (resetKey != null) {
      setPayoutAddress(node.payeeAddress ?? '')
      setPayoutTouched(false)
      setCustomOperatorKey(!currentOperatorIsWalletKey)
      setOperatorPublicKey(currentOperatorIsWalletKey ? '' : node.operatorPublicKey)
      setCustomVotingAddress(!currentVotingIsWalletKey)
      setVotingAddress(currentVotingIsWalletKey ? '' : node.votingAddress)
    }
  }

  const { dto, error, payoutChoice, operatorChoice, votingChoice } = useMemo(
    () => resolveRegistrarUpdateDraft({
      payoutAddress,
      currentPayeeAddress: node.payeeAddress,
      customOperatorKey,
      currentOperatorIsWalletKey,
      operatorPublicKey,
      currentOperatorPublicKey: node.operatorPublicKey,
      customVotingAddress,
      currentVotingIsWalletKey,
      votingAddress,
      currentVotingAddress: node.votingAddress,
      ownerAddress: node.ownerAddress,
      collateralAddress: node.collateralAddress,
      network,
    }),
    [
      payoutAddress,
      node.payeeAddress,
      customOperatorKey,
      currentOperatorIsWalletKey,
      operatorPublicKey,
      node.operatorPublicKey,
      customVotingAddress,
      currentVotingIsWalletKey,
      votingAddress,
      node.votingAddress,
      node.ownerAddress,
      node.collateralAddress,
      network,
    ],
  )

  const run = async (password: string): Promise<MasternodeUpdateResult> => {
    const result = await API.updateMasternodeRegistrar(walletId, node.proTxHash, dto!, password)
    void refreshMasternodes(walletId)
    void refreshBalance(walletId)
    return result
  }

  const trimmedPayout = payoutAddress.trim()
  const trimmedVoting = votingAddress.trim()
  const effectiveVotingForValidation = !customVotingAddress
    ? (currentVotingIsWalletKey && node.votingAddress.trim() !== '' ? node.votingAddress.trim() : null)
    : trimmedVoting
  const payoutInvalid = trimmedPayout !== '' && (
    (payoutChoice === PayoutChoiceKind.Custom && !isValidDashAddress(trimmedPayout, network ?? undefined))
    || (node.ownerAddress != null && trimmedPayout === node.ownerAddress.trim())
    || (payoutChoice === PayoutChoiceKind.Custom && effectiveVotingForValidation != null && trimmedPayout === effectiveVotingForValidation)
  )
  const votingInvalid = customVotingAddress && trimmedVoting !== '' && (
    (trimmedVoting !== node.votingAddress.trim() && !isValidDashChangeAddress(trimmedVoting, network ?? undefined))
    || (node.collateralAddress != null && trimmedVoting === node.collateralAddress.trim())
    || (trimmedVoting !== node.votingAddress.trim() && trimmedPayout !== '' && trimmedVoting === trimmedPayout)
  )
  const banned = isBannedMasternode(node)
  const hideUntouchedNullPayeeError = !payoutTouched && node.payeeAddress == null && trimmedPayout === '' && !payoutInvalid
  const payoutChoiceLabel = PAYOUT_CHOICE_OPTIONS.find(option => option.value === payoutChoice)?.label ?? ''
  const operatorChoiceLabel = REGISTRAR_KEY_CHOICE_OPTIONS.find(option => option.value === operatorChoice)?.label ?? ''
  const votingChoiceLabel = REGISTRAR_KEY_CHOICE_OPTIONS.find(option => option.value === votingChoice)?.label ?? ''

  const editContent = (
    <div className={'mt-4 flex flex-col gap-3'}>
      <div className={'flex flex-col gap-1.5'}>
        <div className={'flex items-center gap-2'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{UPDATE_REGISTRAR_COPY.payoutSection}</Text>
          <CustomBadge
            variant={payoutChoice === PayoutChoiceKind.Keep ? 'muted' : 'accent'}
            size={'xs'}
            text={payoutChoiceLabel}
          />
        </div>
        <RecipientInput
          compact
          value={payoutAddress}
          valueBadge={badgeFor(payoutAddress)}
          onChange={(value) => {
            setPayoutTouched(true)
            setPayoutAddress(value)
          }}
          data={MASTERNODE_PAYOUT_RECIPIENT_COPY}
          ariaLabel={UPDATE_REGISTRAR_COPY.payoutSection}
          validate={addr => isValidDashAddress(addr, network ?? undefined)}
          invalid={payoutInvalid}
          ownOptions={addressOptions}
          ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
          ownOptionsLoading={addressesLoading}
          ownOptionsError={addressesError}
          onRetryOwnOptions={retryAddresses}
        />
      </div>

      <div className={'flex flex-col gap-1.5'}>
        <div className={'flex items-center justify-between gap-2'}>
          <div className={'flex items-center gap-2'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{UPDATE_REGISTRAR_COPY.operatorSection}</Text>
            <CustomBadge
              variant={operatorChoice === RegistrarKeyChoiceKind.Keep ? 'muted' : 'accent'}
              size={'xs'}
              text={operatorChoiceLabel}
            />
          </div>
          <Checkbox
            appearance={'subtle'}
            className={'flex-row-reverse!'}
            checked={customOperatorKey}
            onChange={setCustomOperatorKey}
            label={<Text size={12} weight={'medium'} color={'brand'} opacity={50}>{UPDATE_REGISTRAR_COPY.customPublicKeyCheckbox}</Text>}
          />
        </div>
        <MasternodeFieldInput
          value={customOperatorKey ? operatorPublicKey : UPDATE_REGISTRAR_COPY.walletOperatorKeyAutoDerived}
          onChange={setOperatorPublicKey}
          ariaLabel={UPDATE_REGISTRAR_COPY.operatorSection}
          placeholder={UPDATE_REGISTRAR_COPY.operatorPlaceholder}
          disabled={!customOperatorKey}
          invalid={customOperatorKey && operatorPublicKey.trim() !== '' && !isValidBlsPublicKey(operatorPublicKey)}
        />
        {operatorChoice !== RegistrarKeyChoiceKind.Keep && !banned && (
          <Alert
            tone={AlertTone.Warning}
            icon={<InfoCircleIcon size={14} />}
            title={UPDATE_REGISTRAR_COPY.operatorBanWarningTitle}
            description={UPDATE_REGISTRAR_COPY.operatorBanWarning}
          />
        )}
      </div>

      <div className={'flex flex-col gap-1.5'}>
        <div className={'flex items-center justify-between gap-2'}>
          <div className={'flex items-center gap-2'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{UPDATE_REGISTRAR_COPY.votingSection}</Text>
            <CustomBadge
              variant={votingChoice === RegistrarKeyChoiceKind.Keep ? 'muted' : 'accent'}
              size={'xs'}
              text={votingChoiceLabel}
            />
          </div>
          <Checkbox
            appearance={'subtle'}
            className={'flex-row-reverse!'}
            checked={customVotingAddress}
            onChange={setCustomVotingAddress}
            label={<Text size={12} weight={'medium'} color={'brand'} opacity={50}>{UPDATE_REGISTRAR_COPY.customAddressCheckbox}</Text>}
          />
        </div>
        {!customVotingAddress ? (
          <MasternodeFieldInput
            value={UPDATE_REGISTRAR_COPY.walletVotingKeyAutoDerived}
            onChange={() => {}}
            ariaLabel={UPDATE_REGISTRAR_COPY.votingSection}
            disabled
          />
        ) : (
          <RecipientInput
            compact
            value={votingAddress}
            valueBadge={badgeFor(votingAddress)}
            onChange={setVotingAddress}
            data={MASTERNODE_VOTING_RECIPIENT_COPY}
            ariaLabel={UPDATE_REGISTRAR_COPY.votingSection}
            validate={addr => isValidDashChangeAddress(addr, network ?? undefined)}
            invalid={votingInvalid}
            ownOptions={addressOptions}
            ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
            ownOptionsLoading={addressesLoading}
            ownOptionsError={addressesError}
            onRetryOwnOptions={retryAddresses}
          />
        )}
      </div>

      {error != null && !hideUntouchedNullPayeeError && (
        <Text size={12} weight={'medium'} color={'red'} className={'px-1'}>{error}</Text>
      )}
    </div>
  )

  return (
    <SignedActionModal<MasternodeUpdateResult>
      open={open}
      onClose={onClose}
      title={UPDATE_REGISTRAR_COPY.title}
      description={UPDATE_REGISTRAR_COPY.description}
      edit={{
        content: editContent,
        continueLabel: UPDATE_REGISTRAR_COPY.review,
        canContinue: dto != null,
      }}
      summary={
        dto && (
          <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{REGISTER_MASTERNODE_COPY.proTxHashLabel}</Text>
              <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>{node.proTxHash}</HighlightedIdentifier>
            </div>
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{UPDATE_REGISTRAR_COPY.payoutSection}</Text>
              <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>{dto.payoutAddress ?? node.payeeAddress ?? ''}</HighlightedIdentifier>
            </div>
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{UPDATE_REGISTRAR_COPY.operatorSection}</Text>
              {dto.operator.kind === 'wallet' ? (
                <Text size={12} weight={'extrabold'} color={'brand'} className={'text-right'}>
                  {UPDATE_REGISTRAR_COPY.walletOperatorKeyAutoDerived}
                </Text>
              ) : (
                <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                  {dto.operator.kind === 'external' ? dto.operator.publicKey : node.operatorPublicKey}
                </HighlightedIdentifier>
              )}
            </div>
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{UPDATE_REGISTRAR_COPY.votingSection}</Text>
              {dto.voting.kind === 'wallet' ? (
                <Text size={12} weight={'extrabold'} color={'brand'} className={'text-right'}>
                  {UPDATE_REGISTRAR_COPY.walletVotingKeyAutoDerived}
                </Text>
              ) : (
                <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                  {dto.voting.kind === 'external' ? dto.voting.address : node.votingAddress}
                </HighlightedIdentifier>
              )}
            </div>
          </div>
        )
      }
      confirmLabel={UPDATE_REGISTRAR_COPY.confirm}
      confirmDisabled={dto == null}
      inlineErrors
      pendingLabel={UPDATE_REGISTRAR_COPY.pending}
      run={run}
      renderDone={result => ({
        headline: UPDATE_REGISTRAR_COPY.doneHeadline,
        details: [
          { label: REGISTER_MASTERNODE_COPY.networkFee, value: `${davToDash(result.fee)} ${DASH_UNIT}` },
          { label: REGISTER_MASTERNODE_COPY.peersAcked, value: String(result.peersAcked) },
        ],
        hash: {
          value: result.txid,
          label: UPDATE_REGISTRAR_COPY.txidLabel,
          explorerUrl: network == null ? null : transactionUrl(result.txid, network),
        },
      })}
    />
  )
}
