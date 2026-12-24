import QRCode from 'react-qr-code'
import { Button, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2 } from '@renderer/components/dash-ui-kit-extended/icons'
import Modal from '@renderer/components/ui/Modal'
import { DASHPAY_PROFILE_COPY } from '@renderer/constants/dashPayEnhancements'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { ShareUsernameModalProps } from '@renderer/types/DashPayEnhancements'
import { copyWithToast } from '@renderer/utils/clipboard'
import { buildDashPayUserShareUri } from '@renderer/utils/dashPayShare'

export default function ShareUsernameModal({
  open,
  identifier,
  username,
  onClose,
}: ShareUsernameModalProps): React.JSX.Element {
  const shareUri = buildDashPayUserShareUri(identifier, username)

  return (
    <Modal open={open} onClose={onClose} title={DASHPAY_PROFILE_COPY.shareTitle} size={ModalSize.Sm}>
      <div className={'mt-4 flex flex-col items-center gap-4'}>
        <div className={'rounded-2xl bg-white p-4 shadow-[0_4px_20px_rgba(12,28,51,0.08)]'}>
          <QRCode value={shareUri} size={184} level={'M'} />
        </div>

        {username && (
          <Text reset size={18} weight={'extrabold'} color={'brand'}>
            {username}
          </Text>
        )}

        <div className={`w-full flex flex-col gap-2 ${SURFACE_SECTION}`}>
          <Text reset size={10} weight={'extrabold'} color={'blue-mint'} className={'uppercase tracking-[.12em]'}>
            Identity ID
          </Text>
          <HighlightedIdentifier className={'text-xs!'}>{identifier}</HighlightedIdentifier>
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10 my-1'} />
          <Text reset size={10} weight={'extrabold'} color={'blue-mint'} className={'uppercase tracking-[.12em]'}>
            Share link
          </Text>
          <HighlightedIdentifier className={'text-[.6875rem]! opacity-70'}>{shareUri}</HighlightedIdentifier>
        </div>

        <div className={'flex w-full items-center gap-2'}>
          <Button type={'button'} colorScheme={'primary'} size={'sm'} className={'flex-1 rounded-[.9375rem] gap-1.5'} onClick={() => copyWithToast(shareUri)}>
            <CopyIcon2 size={13} color={'currentColor'} />
            {DASHPAY_PROFILE_COPY.copyLink}
          </Button>
          <Button type={'button'} colorScheme={'primary-light'} size={'sm'} className={'flex-1 rounded-[.9375rem] gap-1.5'} onClick={() => copyWithToast(identifier)}>
            <CopyIcon2 size={13} color={'currentColor'} />
            {DASHPAY_PROFILE_COPY.copyId}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
