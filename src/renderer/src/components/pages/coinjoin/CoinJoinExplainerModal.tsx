import { Text } from '@renderer/components/dash-ui-kit-extended'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import { COINJOIN_COPY, COINJOIN_EXPLAINER_ITEMS } from '@renderer/constants/coinjoin'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { ModalSize } from '@renderer/enums/ModalSize'

interface Props {
  open: boolean
  onClose: () => void
}

export default function CoinJoinExplainerModal({ open, onClose }: Props): React.JSX.Element {
  return (
    <Modal open={open} onClose={onClose} title={COINJOIN_COPY.explainerTitle} size={ModalSize.Md}>
      <div className="mt-4 flex flex-col gap-2.5">
        {COINJOIN_EXPLAINER_ITEMS.map(item => (
          <div key={item.title} className={`${SURFACE_ROW} flex flex-col gap-1`}>
            <Text size={14} weight="bold" color="brand">{item.title}</Text>
            <Text size={12} color="brand" opacity={60}>{item.body}</Text>
          </div>
        ))}
      </div>
      <ModalActions primary={{ label: 'Close', onClick: onClose }} />
    </Modal>
  )
}
