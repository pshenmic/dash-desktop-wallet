export interface PaymentRequest {
  id: number
  walletId: string
  address: string
  amountDuffs: bigint | null
  label: string | null
  message: string | null
  lockIncoming: boolean
  createdAt: number
}
