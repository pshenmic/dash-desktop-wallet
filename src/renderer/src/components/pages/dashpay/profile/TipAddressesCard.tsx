import { useState } from 'react'
import { API } from '@renderer/api'
import type { TipAddressesDto, TipAddressKindDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import { toast } from '@renderer/components/ui/Toast'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import {
  DASHPAY_PROFILE_COPY,
  TIP_ADDRESS_LABELS,
  TIP_ADDRESS_ORDER,
  TIP_ADDRESS_PLACEHOLDERS,
} from '@renderer/constants/dashPayEnhancements'
import { CHIP_ACTION, SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { emitDashPaySocialRefresh } from '@renderer/hooks/useDashPayEnhancements'
import { ExclamationIcon } from '@renderer/components/dash-ui-kit-extended/icons'

interface TipAddressesCardProps {
  walletId: string
  identifier: string
  tipAddresses: TipAddressesDto | null
  onUpdated: (next: TipAddressesDto) => void
}

export default function TipAddressesCard({
  walletId,
  identifier,
  tipAddresses,
  onUpdated,
}: TipAddressesCardProps): React.JSX.Element {
  const [editingKind, setEditingKind] = useState<TipAddressKindDto | null>(null)
  const [addressInput, setAddressInput] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const openEditor = (kind: TipAddressKindDto, preset?: string): void => {
    setEditingKind(kind)
    setAddressInput(preset ?? tipAddresses?.[kind] ?? '')
    setPassword('')
    setError(null)
  }

  const useWalletAddress = async (kind: TipAddressKindDto): Promise<void> => {
    try {
      let addr: string | null = null
      if (kind === 'core') {
        addr = await API.getReceiveAddress(walletId)
      } else if (kind === 'platform') {
        const list = await API.getPlatformAddresses(walletId)
        addr = list[0]?.platformAddress ?? null
      } else {
        addr = await API.getShieldedAddress(walletId)
      }
      if (!addr) {
        toast.warning(`No ${TIP_ADDRESS_LABELS[kind]} address available`)
        return
      }
      openEditor(kind, addr)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load wallet address')
    }
  }

  const submitUpdate = async (value: string | null): Promise<void> => {
    if (!editingKind) return
    if (!password) {
      setError('Password is required')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const next = await API.setTipAddress(walletId, identifier, editingKind, value, password)
      emitDashPaySocialRefresh()
      onUpdated(next)
      toast.success(`${TIP_ADDRESS_LABELS[editingKind]} tip address updated`)
      setEditingKind(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update tip address')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={`flex flex-col gap-2 ${SURFACE_SECTION}`} aria-label={DASHPAY_PROFILE_COPY.tipAddresses}>
      <div className={'flex items-center justify-between gap-2'}>
        <DashboardHeading as={'h3'}>{DASHPAY_PROFILE_COPY.tipAddresses}</DashboardHeading>
      </div>
      <div className={'flex flex-col gap-1.5'}>
        {TIP_ADDRESS_ORDER.map(kind => {
          const current = tipAddresses?.[kind] ?? null
          return (
            <div key={kind} className={`flex flex-wrap items-center justify-between gap-3 ${SURFACE_ROW}`}>
              <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                <Text reset size={12} weight={'bold'} color={'brand'} opacity={60}>
                  {TIP_ADDRESS_LABELS[kind]}
                </Text>
                {current ? (
                  <HighlightedIdentifier className={'text-xs!'}>{current}</HighlightedIdentifier>
                ) : (
                  <Text reset size={12} weight={'medium'} color={'brand'} opacity={40}>
                    {DASHPAY_PROFILE_COPY.notSet}
                  </Text>
                )}
              </div>
              <div className={'flex shrink-0 items-center gap-1.5'}>
                <button type={'button'} onClick={() => void useWalletAddress(kind)} className={`${CHIP_ACTION} font-medium`}>
                  {DASHPAY_PROFILE_COPY.useWallet}
                </button>
                <button type={'button'} onClick={() => openEditor(kind)} className={`${CHIP_ACTION} font-medium`}>
                  {DASHPAY_PROFILE_COPY.set}
                </button>
                {current && (
                  <button type={'button'} onClick={() => openEditor(kind, '')} className={`${CHIP_ACTION} font-medium`}>
                    {DASHPAY_PROFILE_COPY.clear}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <Modal
        open={editingKind != null}
        onClose={() => setEditingKind(null)}
        title={editingKind ? `${TIP_ADDRESS_LABELS[editingKind]} tip address` : DASHPAY_PROFILE_COPY.tipAddresses}
        size={ModalSize.Sm}
      >
        <div className={'mt-4 flex flex-col gap-3'}>
          <label className={'flex flex-col gap-1.5'}>
            <Text reset size={12} weight={'bold'} color={'brand'}>Address</Text>
            <Input
              value={addressInput}
              onChange={e => setAddressInput(e.target.value)}
              placeholder={editingKind ? TIP_ADDRESS_PLACEHOLDERS[editingKind] : ''}
            />
          </label>
          <label className={'flex flex-col gap-1.5'}>
            <Text reset size={12} weight={'bold'} color={'brand'}>{DASHPAY_PROFILE_COPY.password}</Text>
            <Input
              type={'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={'Wallet password'}
            />
          </label>
          {error && (
            <Alert tone={AlertTone.Error} icon={<ExclamationIcon size={16} color={'currentColor'} />} title={error} />
          )}
          <div className={'flex items-center gap-2'}>
            <Button
              type={'button'}
              colorScheme={'primary'}
              disabled={saving || !password}
              onClick={() => void submitUpdate(addressInput.trim() || null)}
              className={'flex-1'}
            >
              {saving ? 'Saving…' : addressInput.trim() ? DASHPAY_PROFILE_COPY.save : DASHPAY_PROFILE_COPY.clear}
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  )
}
