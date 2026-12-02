import type { ExtraPayload, Transaction } from 'dash-core-sdk'
import type {
  MasternodeKeyRole,
  Network,
  SharedRegistrationFundingInputDto,
  SharedRegistrationFundingPreviewDto,
  SharedRegistrationOutputDto,
  SharedRegistrationShareDto,
  SigningKeyDto,
} from '@renderer/api/types'
import type { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import type { NodesTabProps } from './MasternodeScreens'

export type SharedTabProps = NodesTabProps

export interface AddSharedMasternodeModalProps {
  open: boolean
  onClose: () => void
  onSelectParticipate: () => void
  onSelectImport: () => void
}

export interface ParticipateSharedWizardProps {
  walletId: string
  network?: Network
  onBack: () => void
}

export interface UniversalSharedFundingInput extends SharedRegistrationFundingInputDto {
  signingKey: SigningKeyDto
}

export interface UniversalSharedRegistrationPreview extends SharedRegistrationFundingPreviewDto {
  fundingInputs: UniversalSharedFundingInput[]
}

export interface DecodedSharedRegistrationTx {
  tx: Transaction
  payload: InstanceType<typeof ExtraPayload.ProRegTX>
  shares: SharedRegistrationShareDto[]
  outputs: SharedRegistrationOutputDto[]
  collateralDuffs: bigint
  consentHash: string
  warning: string | null
}

export interface SharedStageEligibility {
  canSign: boolean
  reason: string | null
  initialStage?: SharedRegistrationStage
}

export interface PendingPreRegistrationKeyEntry {
  role: MasternodeKeyRole
  publicKey: string
  createdAt: number
}
