import { useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { MixedUtxoDto, Network } from '@renderer/api/types'
import { Button, HighlightedIdentifier, InfoCircleIcon, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import { toast } from '@renderer/components/ui/Toast'
import { COINJOIN_COPY } from '@renderer/constants/coinjoin'
import { SETTINGS_INLINE_INPUT } from '@renderer/constants/settingsControls'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { isValidDashAddress } from '@renderer/utils/address'
import { davToDash } from '@renderer/utils/balance'
import { estimateMixedSweep } from '@renderer/utils/coinjoin'
import { getErrorMessage } from '@renderer/utils/error'

interface Props {
  open: boolean
  walletId: string
  network: Network
  onClose: () => void
  onMoved: () => Promise<void>
}

export default function MoveMixedModal({ open, walletId, network, onClose, onMoved }: Props): React.JSX.Element {
  const [mixed, setMixed] = useState<MixedUtxoDto[]>([])
  const [loading, setLoading] = useState(false)
  const [destination, setDestination] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!open) return
    setPassword('')
    setError(null)
    setSending(false)
    setLoading(true)
    API.getMixedUtxos(walletId)
      .then(list => setMixed(list))
      .catch(err => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [open, walletId])

  const summary = useMemo(() => estimateMixedSweep(mixed), [mixed])
  const trimmedDest = destination.trim()
  const destValid = trimmedDest.length > 0 && isValidDashAddress(trimmedDest, network)

  const fillReceiveAddress = async (): Promise<void> => {
    try {
      const addr = await API.getReceiveAddress(walletId)
      if (!addr) {
        setError('No receive address available.')
        return
      }
      setDestination(addr)
      setError(null)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const handleMove = async (): Promise<void> => {
    if (!destValid || summary.netDuffs <= 0n || !password || sending) return
    setSending(true)
    setError(null)
    try {
      const outpoints = mixed
        .filter(u => !u.isLocked && !u.isCollateral && u.rounds > 0)
        .map(u => ({ txid: u.txid, vout: u.vout }))
      await API.sendTransaction(
        walletId,
        [{ address: trimmedDest, amountDuffs: summary.netDuffs }],
        password,
        { kind: 'outpoints', outpoints },
      )
      toast.success('Mixed funds sent.')
      await onMoved()
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => { if (!sending) onClose() }}
      title={COINJOIN_COPY.moveTitle}
      description={COINJOIN_COPY.moveDescription}
      size={ModalSize.Md}
      dismissible={!sending}
    >
      <div className="mt-4 flex flex-col gap-3">
        <div className={`${SURFACE_ROW} flex flex-col gap-2`}>
          <div className="flex items-center justify-between text-sm">
            <Text size={12} color="brand" opacity={50}>Mixed inputs</Text>
            <Text size={12} weight="bold" color="brand" className="tabular-nums">{loading ? '…' : summary.count}</Text>
          </div>
          <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />
          <div className="flex items-center justify-between text-sm">
            <Text size={12} color="brand" opacity={50}>Estimated fee</Text>
            <Text size={12} weight="bold" color="brand" className="tabular-nums">{davToDash(summary.feeDuffs)} DASH</Text>
          </div>
          <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />
          <div className="flex items-center justify-between text-sm">
            <Text size={12} color="brand" opacity={50}>Net amount</Text>
            <Text size={12} weight="bold" color="brand" className="tabular-nums">{davToDash(summary.netDuffs)} DASH</Text>
          </div>
        </div>

        <Alert
          tone={AlertTone.Warning}
          icon={<InfoCircleIcon size={16} color="currentColor" />}
          title="No change output"
          description={COINJOIN_COPY.moveLeftoverWarning}
        />
        {summary.privacyWarning && (
          <Alert
            tone={AlertTone.Warning}
            icon={<InfoCircleIcon size={16} color="currentColor" />}
            title="Large input set"
            description={COINJOIN_COPY.movePrivacyWarning}
          />
        )}

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="coinjoin-move-dest" className="text-xs font-medium text-dash-primary-dark-blue/70 dark:text-white/70">
              {COINJOIN_COPY.moveDestination}
            </label>
            <Button
              type="button"
              size="compact"
              variant="outline"
              colorScheme="primary-light"
              onClick={() => { void fillReceiveAddress() }}
            >
              {COINJOIN_COPY.useReceiveAddress}
            </Button>
          </div>
          <Input
            id="coinjoin-move-dest"
            type="text"
            value={destination}
            placeholder="Enter Dash address"
            variant="filled"
            colorScheme="light"
            onChange={e => { setDestination(e.target.value); setError(null) }}
            className={`w-full ${SETTINGS_INLINE_INPUT}`}
          />
          {destValid && (
            <div className="pt-1">
              <HighlightedIdentifier className="text-xs break-all dash-text-default">
                {trimmedDest}
              </HighlightedIdentifier>
            </div>
          )}
        </div>

        <PasswordField
          id="coinjoin-move-password"
          value={password}
          onChange={value => { setPassword(value); setError(null) }}
          onSubmit={handleMove}
          error={error}
          disabled={sending}
        />

        <ModalActions
          secondary={{ label: 'Cancel', onClick: onClose, disabled: sending }}
          primary={{
            label: sending ? 'Sending…' : 'Send Mixed Funds',
            onClick: () => { void handleMove() },
            disabled: loading || !destValid || summary.netDuffs <= 0n || !password || sending,
          }}
        />
      </div>
    </Modal>
  )
}
