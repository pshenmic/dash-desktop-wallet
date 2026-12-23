import type { MasternodeDto } from '@renderer/api/types'

export interface SharedDissolveActorOption {
  actorIndex: number
  ownerAddress: string
  amountDuffs: bigint
  ratio: number
  origin: 'wallet' | 'imported'
}

export interface DissolveSharedMasternodeModalProps {
  walletId: string
  node: MasternodeDto
  labelsByAddress?: ReadonlyMap<string, string>
  walletAddresses?: ReadonlySet<string>
  open: boolean
  onClose: () => void
  onDissolved?: () => void
}
