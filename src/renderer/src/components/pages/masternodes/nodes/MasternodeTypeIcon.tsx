import { EvoServerIcon, ServerIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import { EVO_MASTERNODE_TYPE } from '@renderer/constants/masternodes'
import { MASTERNODE_TYPE_ICON_SIZES } from '@renderer/constants/masternodeNodes'
import type { MasternodeTypeIconProps } from '@renderer/types/MasternodeNodes'
import { masternodeTypeIconToneClass } from '@renderer/utils/masternodeNodes'

export default function MasternodeTypeIcon({
  type,
  size = 'md',
  className = '',
}: MasternodeTypeIconProps): React.JSX.Element {
  const isEvo = type === EVO_MASTERNODE_TYPE
  const { containerClass, iconSize } = MASTERNODE_TYPE_ICON_SIZES[size]
  const toneClass = masternodeTypeIconToneClass(type)

  return (
    <span
      aria-hidden={'true'}
      className={`flex shrink-0 items-center justify-center border ${containerClass} ${toneClass} ${className}`}
    >
      {isEvo ? <EvoServerIcon size={iconSize} color={'currentColor'} /> : <ServerIcon size={iconSize} color={'currentColor'} />}
    </span>
  )
}
