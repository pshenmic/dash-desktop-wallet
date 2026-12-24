import { HighlightedIdentifier } from '@renderer/components/dash-ui-kit-extended'
import { ErrorIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { DUPLICATE_RECIPIENTS_COPY } from '@renderer/constants/uri'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { DuplicateRecipientsModalProps } from '@renderer/types/Uri'

export default function DuplicateRecipientsModal({
  open,
  duplicates,
  onConfirm,
  onClose,
}: DuplicateRecipientsModalProps): React.JSX.Element {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={DUPLICATE_RECIPIENTS_COPY.title}
      description={DUPLICATE_RECIPIENTS_COPY.description}
      size={ModalSize.Md}
    >
      <div className="mt-4 flex flex-col gap-3">
        <Alert
          tone={AlertTone.Warning}
          icon={<ErrorIcon size={16} color="currentColor" />}
          title={`${duplicates.length} duplicate ${duplicates.length === 1 ? 'address' : 'addresses'} in this transaction`}
        />
        <div className="flex flex-col gap-2">
          {duplicates.map((address) => (
            <div key={address} className={SURFACE_ROW}>
              <HighlightedIdentifier className="break-all font-mono text-xs dash-text-default">
                {address}
              </HighlightedIdentifier>
            </div>
          ))}
        </div>
        <ModalActions
          secondary={{ label: DUPLICATE_RECIPIENTS_COPY.cancel, onClick: onClose }}
          primary={{ label: DUPLICATE_RECIPIENTS_COPY.confirm, onClick: onConfirm }}
        />
      </div>
    </Modal>
  )
}
