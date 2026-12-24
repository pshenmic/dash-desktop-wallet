import { useMemo, useState } from 'react'
import { API } from '@renderer/api'
import { Button, InfoTooltip, KeyIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Checkbox from '@renderer/components/ui/Checkbox'
import NoResults from '@renderer/components/ui/NoResults'
import { toast } from '@renderer/components/ui/Toast'
import { RECEIVE_EMPTY_TEXTS } from '@renderer/constants/receiveCard'
import { RECEIVE_FORM_COPY, RECEIVE_HISTORY_COPY } from '@renderer/constants/receivePage'
import { refreshAddresses } from '@renderer/hooks/useAdresses'
import { invalidateAsyncCache } from '@renderer/hooks/useAsyncWithCache'
import {
  addReceiveRequest,
  deleteReceiveRequest,
  refreshReceiveRequests,
  useReceiveRequests,
} from '@renderer/hooks/useReceiveRequests'
import type { ReceiveAddressCardProps, ReceiveRequestDto } from '@renderer/types/ReceiveRequest'
import { resolveActiveReceiveCoreAddress } from '@renderer/utils/addressLock'
import {
  claimedReceiveAddresses,
  nextReceiveCoreAddress,
} from '@renderer/utils/receiveDefaults'
import { receiveAmountDuffs } from '@renderer/utils/receiveInvoice'
import { TREZOR_COPY } from '@renderer/constants/trezor'
import { useActiveHardwareWallet, withTrezorPromptPolling } from '@renderer/hooks/useTrezorPrompt'
import { getErrorMessage } from '@renderer/utils/error'
import ReceiveRequestForm from './ReceiveRequestForm'
import ReceiveRequestModal from './ReceiveRequestModal'
import ReceiveRequestsTable from './ReceiveRequestsTable'

export default function ReceiveAddressCard({
  walletId,
  addresses,
  defaultAddress,
}: ReceiveAddressCardProps): React.JSX.Element {
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [derivedAddress, setDerivedAddress] = useState<string | null>(null)
  const [lockIncoming, setLockIncoming] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState<ReceiveRequestDto | null>(null)
  const [verifyingTrezor, setVerifyingTrezor] = useState(false)
  const { isHardware } = useActiveHardwareWallet(walletId)

  const { requests, loading, err } = useReceiveRequests(walletId, 'core')
  const claimed = useMemo(() => claimedReceiveAddresses(requests), [requests])
  const currentAddress = useMemo(
    () => resolveActiveReceiveCoreAddress({ addresses, claimed, defaultAddress, derivedAddress }),
    [addresses, claimed, defaultAddress, derivedAddress],
  )
  const currentAddressIndex = useMemo(
    () => addresses.find(row => row.address === currentAddress)?.index ?? 0,
    [addresses, currentAddress],
  )

  const handleVerifyOnTrezor = async (): Promise<void> => {
    if (!walletId || !currentAddress || verifyingTrezor) return
    setVerifyingTrezor(true)
    try {
      await withTrezorPromptPolling(() => API.verifyTrezorAddress(walletId, currentAddressIndex))
      toast.success(TREZOR_COPY.verifiedSuccess)
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setVerifyingTrezor(false)
    }
  }

  const handleClear = (): void => {
    setLabel('')
    setAmount('')
    setLockIncoming(false)
    setFormError(null)
  }

  const handleSave = async (): Promise<void> => {
    if (!walletId || !currentAddress || busy) return
    setBusy(true)
    setFormError(null)
    try {
      await addReceiveRequest(
        walletId,
        currentAddress,
        label,
        receiveAmountDuffs(amount),
        null,
        lockIncoming,
      )
      const nextClaimed = new Set(claimed)
      nextClaimed.add(currentAddress)
      const nextUnused = nextReceiveCoreAddress(addresses, nextClaimed, defaultAddress)
      if (!nextUnused) {
        const fresh = await API.addWalletAddress(walletId, false)
        setDerivedAddress(fresh)
      }
      invalidateAsyncCache('receiveAddress', walletId)
      await refreshAddresses(walletId)
      setLabel('')
      setAmount('')
      setLockIncoming(false)
      toast.success(RECEIVE_HISTORY_COPY.requestCreated)
    } catch (error) {
      const message = error instanceof Error ? error.message : RECEIVE_HISTORY_COPY.requestFailed
      setFormError(message)
      toast.error(RECEIVE_HISTORY_COPY.requestFailed)
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (request: ReceiveRequestDto): Promise<void> => {
    if (!walletId) return
    try {
      await deleteReceiveRequest(walletId, request.id)
      invalidateAsyncCache('receiveAddress', walletId)
      void refreshAddresses(walletId)
      if (selectedRequest?.id === request.id) setSelectedRequest(null)
      toast.success(RECEIVE_HISTORY_COPY.deleteSuccess)
    } catch {
      toast.error(RECEIVE_HISTORY_COPY.deleteFailed)
    }
  }

  return (
    <div className={"flex min-w-0 flex-col gap-6 w-full"}>
      {currentAddress ? (
        <ReceiveRequestForm
          address={currentAddress}
          kind={"core"}
          label={label}
          amount={amount}
          busy={busy}
          error={formError}
          submitDisabled={!walletId}
          hasExtraValues={lockIncoming}
          headerExtra={isHardware ? (
            <Button
              type="button"
              variant="solid"
              colorScheme="primary-light"
              size="compact"
              disabled={verifyingTrezor || busy}
              onClick={() => { void handleVerifyOnTrezor() }}
              className="gap-1.5 rounded-lg px-2.5! py-1! text-xs! normal-case!"
            >
              <KeyIcon size={12} color="currentColor" />
              {verifyingTrezor ? TREZOR_COPY.verifyingOnDevice : TREZOR_COPY.verifyOnDevice}
            </Button>
          ) : undefined}
          extraFields={walletId != null ? (
            <div className={'flex items-center gap-1.5'}>
              <Checkbox
                appearance={'subtle'}
                checked={lockIncoming}
                disabled={busy}
                onChange={(checked) => {
                  setFormError(null)
                  setLockIncoming(checked)
                }}
                label={(
                  <Text size={12} weight={'medium'} color={'brand'}>
                    {RECEIVE_FORM_COPY.lockIncomingLabel}
                  </Text>
                )}
              />
              <InfoTooltip
                content={RECEIVE_FORM_COPY.lockIncomingTooltip}
                ariaLabel={RECEIVE_FORM_COPY.lockIncomingTooltipAria}
                side={'right'}
                className={'size-4! [&_svg]:size-3.5'}
              />
            </div>
          ) : undefined}
          onLabelChange={(val) => {
            setFormError(null)
            setLabel(val)
          }}
          onAmountChange={(val) => {
            setFormError(null)
            setAmount(val)
          }}
          onClear={handleClear}
          onSubmit={handleSave}
        />
      ) : (
        <NoResults noResults={RECEIVE_EMPTY_TEXTS.noCoreAddresses} />
      )}

      <ReceiveRequestsTable
        requests={requests}
        loading={loading}
        error={err}
        onSelect={setSelectedRequest}
        onDelete={handleDelete}
        onRetry={walletId ? () => refreshReceiveRequests(walletId) : undefined}
      />

      <ReceiveRequestModal
        request={selectedRequest}
        onClose={() => setSelectedRequest(null)}
      />
    </div>
  )
}
