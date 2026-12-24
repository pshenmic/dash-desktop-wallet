import WalletConnect from '@renderer/components/pages/walletconnect/Page'
import { useAuth } from '@renderer/contexts/AuthContext'

export default function WalletConnectPage(): React.JSX.Element | null {
  const { status } = useAuth()
  const walletId = status?.selectedWalletId
  if (walletId == null) return null
  return <WalletConnect key={walletId} walletId={walletId} />
}
