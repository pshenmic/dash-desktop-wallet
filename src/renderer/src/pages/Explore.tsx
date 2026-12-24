import Explore from '@renderer/components/pages/explore/Page'
import { useAuth } from '@renderer/contexts/AuthContext'

export default function ExplorePage(): React.JSX.Element | null {
  const { status } = useAuth()
  const walletId = status?.selectedWalletId
  if (walletId == null) return null
  return <Explore key={walletId} walletId={walletId} />
}
