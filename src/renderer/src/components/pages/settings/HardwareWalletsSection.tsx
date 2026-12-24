import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { TrezorDiscoveryResult } from '@renderer/api/types'
import {
  Button,
  CheckIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  Input,
  KeyIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Spinner from '@renderer/components/ui/Spinner'
import StatusPill from '@renderer/components/ui/StatusPill'
import { toast } from '@renderer/components/ui/Toast'
import { SETTINGS_INLINE_INPUT } from '@renderer/constants/settingsControls'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { TREZOR_COPY, TREZOR_MODELS } from '@renderer/constants/trezor'
import { AlertTone } from '@renderer/enums/AlertTone'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import { withTrezorPromptPolling } from '@renderer/hooks/useTrezorPrompt'
import { refreshWallets } from '@renderer/hooks/useWallets'
import { isHardwareWallet, type HardwareWalletsSectionProps } from '@renderer/types/Trezor'
import { getErrorMessage } from '@renderer/utils/error'

export default function HardwareWalletsSection({
  walletId,
  network,
  wallets,
  onPaired,
}: HardwareWalletsSectionProps): React.JSX.Element {
  const [discovery, setDiscovery] = useState<TrezorDiscoveryResult | null>(null)
  const [scanning, setScanning] = useState(false)
  const [pairing, setPairing] = useState(false)
  const [label, setLabel] = useState('')

  const activeWallet = walletId ? wallets.find(w => w.walletId === walletId) ?? null : null
  const activeIsHardware = isHardwareWallet(activeWallet)
  const targetNetwork = network ?? 'mainnet'

  const scanDevices = useCallback(async (): Promise<void> => {
    setScanning(true)
    try {
      const result = await API.listConnectedTrezorDevices()
      setDiscovery(result)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setScanning(false)
    }
  }, [])

  useEffect(() => {
    void scanDevices()
  }, [scanDevices])

  const handlePair = async (): Promise<void> => {
    if (pairing) return
    setPairing(true)
    try {
      const paired = await withTrezorPromptPolling(() =>
        API.pairTrezorWallet(targetNetwork, label.trim() || null),
      )
      setLabel('')
      refreshWallets()
      toast.success(`Paired ${paired.label}`)
      onPaired?.(paired.walletId)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setPairing(false)
    }
  }

  const devices = discovery?.devices ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {TREZOR_MODELS.map((model) => {
          const connected = devices.find(d => d.model === model.id)
          return (
            <div
              key={model.id}
              className={`flex items-center gap-3 ${SURFACE_ROW}`}
            >
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint">
                <KeyIcon size={16} color="currentColor" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <Text size={14} weight="extrabold" color="brand">
                    {model.name}
                  </Text>
                  <StatusPill tone={connected ? StatusPillTone.Success : StatusPillTone.Inactive}>
                    {connected ? (connected.locked ? TREZOR_COPY.deviceLockedLabel : TREZOR_COPY.deviceReadyLabel) : model.code}
                  </StatusPill>
                </div>
                <Text size={12} weight="medium" color="brand" opacity={50}>
                  {`${model.firmware} · ${model.inputHint}`}
                </Text>
              </div>
            </div>
          )
        })}
      </div>

      {activeIsHardware && activeWallet && (
        <div className={`flex flex-col gap-2.5 ${SURFACE_ROW}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckIcon size={14} color="currentColor" className="text-dash-brand dark:text-dash-mint [&_circle]:hidden" />
              <Text size={14} weight="extrabold" color="brand">
                {activeWallet.label ?? (activeWallet.deviceType === 'trezor_one' ? 'Trezor Model One' : 'Trezor Model T')}
              </Text>
            </div>
            <StatusPill tone={StatusPillTone.Accent}>{TREZOR_COPY.watchOnlyBadge}</StatusPill>
          </div>
          <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <Text size={12} weight="medium" color="brand" opacity={50}>Account</Text>
            <Text size={12} weight="extrabold" color="brand" className="font-mono">
              {activeWallet.network === 'testnet' ? "m/44'/1'/0'" : "m/44'/5'/0'"}
            </Text>
          </div>
          {activeWallet.deviceFingerprint && (
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <Text size={12} weight="medium" color="brand" opacity={50}>Fingerprint</Text>
              <HighlightedIdentifier className="font-mono! text-xs! break-all">
                {activeWallet.deviceFingerprint}
              </HighlightedIdentifier>
            </div>
          )}
        </div>
      )}

      <div className={`flex flex-col gap-3 ${SURFACE_ROW}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <Text size={14} weight="extrabold" color="brand">
              {devices.length > 0
                ? `${devices[0].modelLabel}${devices[0].firmwareVersion ? ` v${devices[0].firmwareVersion}` : ''}`
                : TREZOR_COPY.noDeviceTitle}
            </Text>
            <Text size={12} weight="medium" color="brand" opacity={50}>
              {devices.length > 0
                ? `${devices[0].transport === 'emulator' ? 'Emulator' : devices[0].transport === 'mock' ? 'Simulated' : 'USB'} · ${devices[0].locked ? TREZOR_COPY.deviceLockedLabel : TREZOR_COPY.deviceReadyLabel}`
                : `Network: ${targetNetwork}`}
            </Text>
          </div>
          <Button
            type="button"
            variant="solid"
            colorScheme="primary-light"
            size="compact"
            disabled={scanning || pairing}
            onClick={() => { void scanDevices() }}
            className="gap-1.5 rounded-xl normal-case!"
          >
            {scanning && <Spinner size={12} className="text-current" />}
            {scanning ? TREZOR_COPY.scanningButton : TREZOR_COPY.scanButton}
          </Button>
        </div>

        <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />

        <div className="flex items-center gap-2.5">
          <div className="min-w-0 flex-1">
            <Input
              id="trezor-wallet-label"
              type="text"
              variant="filled"
              colorScheme="light"
              placeholder={TREZOR_COPY.labelPlaceholder}
              value={label}
              disabled={pairing}
              onChange={(e) => setLabel(e.target.value)}
              className={`w-full ${SETTINGS_INLINE_INPUT}`}
            />
          </div>
          <Button
            type="button"
            variant="solid"
            colorScheme="primary"
            size="compact"
            disabled={pairing}
            onClick={() => { void handlePair() }}
            className="shrink-0 gap-2 rounded-xl normal-case!"
          >
            {pairing && <Spinner size={14} className="text-current" />}
            {pairing ? TREZOR_COPY.connectingButton : TREZOR_COPY.connectButton}
          </Button>
        </div>
      </div>

      {discovery?.notice && (
        <Alert
          tone={AlertTone.Info}
          icon={<InfoCircleIcon size={16} color="currentColor" />}
          title={discovery.notice}
        />
      )}
    </div>
  )
}
