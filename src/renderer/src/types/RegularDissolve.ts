import type {
  CoreRecipient,
  CoreSpendSource,
  FeeParams,
  ListedUtxo,
  MasternodeDto,
  OperationFee,
  SendResult,
} from '@renderer/api/types'
import type { TransferOperation } from '@renderer/enums/TransferOperation'
import type { PendingDissolveEntry } from './SharedDissolve'

export interface RegularDissolveResult {
  txid: string
  feeDuffs: bigint
  netAmountDuffs: bigint
  targetAddress: string
  unlockedCollateral: boolean
}

export interface ExecuteRegularDissolveInput {
  walletId: string
  proTxHash: string
  txid: string
  vout: number
  targetAddress: string
  password: string
  fallbackFeeDuffs?: bigint | null
}

export type ExecuteRegularDissolveOutcome =
  | { ok: true; result: RegularDissolveResult }
  | { ok: false; invalidPassword: true }

export interface ExecuteRegularDissolveDeps {
  verifyWalletPassword: (walletId: string, password: string) => Promise<boolean>
  getUtxos: (walletId: string) => Promise<ListedUtxo[]>
  setUtxoLocked: (walletId: string, txid: string, vout: number, locked: boolean) => Promise<void>
  estimateFee: (walletId: string, operation: TransferOperation, params: FeeParams) => Promise<OperationFee>
  sendTransaction: (
    walletId: string,
    recipients: CoreRecipient[],
    password: string,
    source?: CoreSpendSource,
  ) => Promise<SendResult>
  recordPendingDissolve: (walletId: string, entry: PendingDissolveEntry) => void
  refreshAfterDissolve?: (walletId: string) => void
  now?: () => number
}

export interface DissolveRegularMasternodeModalProps {
  walletId: string
  node: MasternodeDto
  labelsByAddress?: ReadonlyMap<string, string>
  walletAddresses?: ReadonlySet<string>
  open: boolean
  onClose: () => void
  onDissolved?: () => void
}
