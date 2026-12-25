import { useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { MasternodeUpdateResult } from '@renderer/api/types'
import { HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import SignedActionModal from '@renderer/components/modal/SignedActionModal'
import RecipientInput from '@renderer/components/pages/transfer/RecipientInput'
import CountryFlag from '@renderer/components/ui/CountryFlag'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  MASTERNODE_OPERATOR_PAYOUT_RECIPIENT_COPY,
  MASTERNODE_YOUR_ADDRESSES_HEADING,
} from '@renderer/constants/masternodeAddresses'
import { OPERATOR_PAYOUT_ADDRESS_LABEL } from '@renderer/constants/masternodeKeys'
import { REGISTER_MASTERNODE_COPY, UPDATE_SERVICE_COPY } from '@renderer/constants/masternodeNodes'
import {
  MAINNET_PLATFORM_HTTP_PORT,
  MAINNET_PLATFORM_P2P_PORT,
  TESTNET_DEFAULT_PLATFORM_HTTP_PORT,
  TESTNET_DEFAULT_PLATFORM_P2P_PORT,
  UNASSIGNED_SERVICE_ADDRESS,
} from '@renderer/constants/masternodes'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { refreshAddresses, useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { useGeoInfo } from '@renderer/hooks/useGeoInfo'
import { refreshMasternodes } from '@renderer/hooks/useMasternodes'
import { useWalletAddressOptions } from '@renderer/hooks/useWalletAddressOptions'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type { UpdateServiceModalProps } from '@renderer/types/MasternodeNodes'
import { isValidDashAddress } from '@renderer/utils/address'
import { davToDash } from '@renderer/utils/balance'
import { transactionUrl } from '@renderer/utils/explorer'
import {
  buildServiceUpdate,
  isPlatformPortInvalid,
  isValidPlatformNodeId,
  isValidServiceIp,
  splitIpPortInput,
  validateServiceEndpoint,
} from '@renderer/utils/masternodeActions'
import { shouldAssignOperatorPayoutLabel } from '@renderer/utils/masternodeKeyDetection'
import MasternodeFieldInput from './MasternodeFieldInput'

export default function UpdateServiceModal({
  walletId,
  node,
  open,
  onClose,
}: UpdateServiceModalProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? null
  const walletAddresses = useWalletAddressSet(open ? walletId : undefined)
  const {
    options: addressOptions,
    labelsByAddress,
    badgeFor,
    loading: addressesLoading,
    err: addressesError,
    retry: retryAddresses,
  } = useWalletAddressOptions(open ? walletId : undefined)
  const [serviceAddress, setServiceAddress] = useState(
    node.serviceAddress && node.serviceAddress !== UNASSIGNED_SERVICE_ADDRESS ? node.serviceAddress : '',
  )
  const [operatorPayoutAddress, setOperatorPayoutAddress] = useState('')
  const [platformNodeId, setPlatformNodeId] = useState(node.platformNodeId ?? '')
  const [platformP2PPort, setPlatformP2PPort] = useState(
    String(node.platformP2PPort ?? (network === 'testnet' ? TESTNET_DEFAULT_PLATFORM_P2P_PORT : MAINNET_PLATFORM_P2P_PORT)),
  )
  const [platformHttpPort, setPlatformHttpPort] = useState(
    String(node.platformHttpPort ?? (network === 'testnet' ? TESTNET_DEFAULT_PLATFORM_HTTP_PORT : MAINNET_PLATFORM_HTTP_PORT)),
  )
  const [touched, setTouched] = useState(false)

  const parsedHost = splitIpPortInput(serviceAddress).ip.trim()
  const geoIp = isValidServiceIp(parsedHost) ? parsedHost : ''
  const geoAddresses = useMemo(() => (geoIp ? [geoIp] : []), [geoIp])
  const geoInfo = useGeoInfo(geoAddresses)
  const serviceCountryCode = geoIp ? geoInfo[geoIp] : null

  const { dto, error } = useMemo(
    () => buildServiceUpdate({
      type: node.type,
      serviceAddress,
      operatorPayoutAddress,
      platformNodeId,
      platformP2PPort,
      platformHttpPort,
      network,
    }),
    [node.type, serviceAddress, operatorPayoutAddress, platformNodeId, platformP2PPort, platformHttpPort, network],
  )

  const run = async (password: string): Promise<MasternodeUpdateResult> => {
    const result = await API.updateMasternodeService(walletId, node.proTxHash, dto!, password)
    const payoutAddress = dto?.operatorPayoutAddress?.trim() ?? ''
    if (payoutAddress !== '' && walletAddresses.has(payoutAddress)) {
      const existingLabel = labelsByAddress.get(payoutAddress) ?? ''
      if (shouldAssignOperatorPayoutLabel(existingLabel)) {
        try {
          await API.setAddressLabel(walletId, payoutAddress, OPERATOR_PAYOUT_ADDRESS_LABEL)
          await refreshAddresses(walletId)
        } catch {}
      }
    }
    void refreshMasternodes(walletId)
    void refreshBalance(walletId)
    return result
  }

  const editContent = (
    <div className={'mt-4 flex flex-col gap-3'}>
      <div className={'flex flex-col gap-1.5'}>
        <div className={'flex min-h-4 items-center justify-between gap-2'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{UPDATE_SERVICE_COPY.serviceLabel}</Text>
          {serviceCountryCode && (
            <CountryFlag
              code={serviceCountryCode}
              size={'sm'}
              showLabel
              className={'shrink-0 text-xs font-medium text-dash-primary-dark-blue/70 dark:text-white/70'}
            />
          )}
        </div>
        <MasternodeFieldInput
          value={serviceAddress}
          onChange={value => { setTouched(true); setServiceAddress(value) }}
          ariaLabel={UPDATE_SERVICE_COPY.serviceLabel}
          placeholder={UPDATE_SERVICE_COPY.servicePlaceholder}
          invalid={serviceAddress.trim() !== '' && validateServiceEndpoint(serviceAddress, network).error != null}
        />
      </div>

      <div className={'flex flex-col gap-1.5'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{UPDATE_SERVICE_COPY.operatorPayoutLabel}</Text>
        <RecipientInput
          compact
          value={operatorPayoutAddress}
          valueBadge={badgeFor(operatorPayoutAddress)}
          onChange={value => { setTouched(true); setOperatorPayoutAddress(value) }}
          data={MASTERNODE_OPERATOR_PAYOUT_RECIPIENT_COPY}
          ariaLabel={UPDATE_SERVICE_COPY.operatorPayoutLabel}
          validate={addr => isValidDashAddress(addr, network ?? undefined)}
          ownOptions={addressOptions}
          ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
          ownOptionsLoading={addressesLoading}
          ownOptionsError={addressesError}
          onRetryOwnOptions={retryAddresses}
        />
      </div>

      {node.type === 'Evo' && (
        <div className={'flex flex-col gap-3'}>
          <div className={'flex flex-col gap-1.5'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{REGISTER_MASTERNODE_COPY.platformNodeIdLabel}</Text>
            <MasternodeFieldInput
              value={platformNodeId}
              onChange={value => { setTouched(true); setPlatformNodeId(value) }}
              ariaLabel={REGISTER_MASTERNODE_COPY.platformNodeIdLabel}
              placeholder={REGISTER_MASTERNODE_COPY.platformNodeIdPlaceholder}
              invalid={platformNodeId.trim() !== '' && !isValidPlatformNodeId(platformNodeId)}
            />
          </div>
          <div className={'grid grid-cols-2 items-end gap-3'}>
            <div className={'flex flex-col gap-1.5'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{REGISTER_MASTERNODE_COPY.platformP2PPortLabel}</Text>
              <MasternodeFieldInput
                value={platformP2PPort}
                onChange={value => { setTouched(true); setPlatformP2PPort(value) }}
                ariaLabel={REGISTER_MASTERNODE_COPY.platformP2PPortLabel}
                tabular
                invalid={isPlatformPortInvalid(
                  platformP2PPort,
                  MAINNET_PLATFORM_P2P_PORT,
                  platformHttpPort,
                  serviceAddress.includes(':') ? serviceAddress.split(':')[1] : null,
                  network,
                )}
              />
            </div>
            <div className={'flex flex-col gap-1.5'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{REGISTER_MASTERNODE_COPY.platformHttpPortLabel}</Text>
              <MasternodeFieldInput
                value={platformHttpPort}
                onChange={value => { setTouched(true); setPlatformHttpPort(value) }}
                ariaLabel={REGISTER_MASTERNODE_COPY.platformHttpPortLabel}
                tabular
                invalid={isPlatformPortInvalid(
                  platformHttpPort,
                  MAINNET_PLATFORM_HTTP_PORT,
                  platformP2PPort,
                  serviceAddress.includes(':') ? serviceAddress.split(':')[1] : null,
                  network,
                )}
              />
            </div>
          </div>
        </div>
      )}

      {error != null && (touched || serviceAddress.trim() !== '' || operatorPayoutAddress.trim() !== '') && (
        <Text size={12} weight={'medium'} color={'red'} className={'px-1'}>{error}</Text>
      )}
    </div>
  )

  return (
    <SignedActionModal<MasternodeUpdateResult>
      open={open}
      onClose={onClose}
      title={UPDATE_SERVICE_COPY.title}
      description={UPDATE_SERVICE_COPY.description}
      edit={{
        content: editContent,
        continueLabel: UPDATE_SERVICE_COPY.review,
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
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{UPDATE_SERVICE_COPY.serviceLabel}</Text>
              <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums text-right'}>{dto.serviceAddress}</Text>
            </div>
            {dto.operatorPayoutAddress != null && (
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{UPDATE_SERVICE_COPY.operatorPayoutLabel}</Text>
                <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>{dto.operatorPayoutAddress}</HighlightedIdentifier>
              </div>
            )}
            {node.type === 'Evo' && (
              <>
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{REGISTER_MASTERNODE_COPY.platformNodeIdLabel}</Text>
                  <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>{dto.platformNodeId ?? ''}</HighlightedIdentifier>
                </div>
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{REGISTER_MASTERNODE_COPY.platformP2PPortLabel}</Text>
                  <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums text-right'}>{`${dto.platformP2PPort} / ${dto.platformHttpPort}`}</Text>
                </div>
              </>
            )}
          </div>
        )
      }
      confirmLabel={UPDATE_SERVICE_COPY.confirm}
      confirmDisabled={dto == null}
      inlineErrors
      pendingLabel={UPDATE_SERVICE_COPY.pending}
      run={run}
      renderDone={result => ({
        headline: UPDATE_SERVICE_COPY.doneHeadline,
        details: [
          { label: REGISTER_MASTERNODE_COPY.networkFee, value: `${davToDash(result.fee)} ${DASH_UNIT}` },
          { label: REGISTER_MASTERNODE_COPY.peersAcked, value: String(result.peersAcked) },
        ],
        hash: {
          value: result.txid,
          label: UPDATE_SERVICE_COPY.txidLabel,
          explorerUrl: network == null ? null : transactionUrl(result.txid, network),
        },
      })}
    />
  )
}
