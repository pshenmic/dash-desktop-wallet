import CoinJoinPageView from '@renderer/components/pages/coinjoin/Page'
import { useAuth } from '@renderer/contexts/AuthContext'

export default function CoinJoinPage(): React.JSX.Element {
  const { status } = useAuth()
  const walletId = status?.selectedWalletId ?? null
  if (!walletId) return <></>
  return <CoinJoinPageView key={walletId} walletId={walletId} />
}
