import Tools from '@renderer/components/pages/tools/Page'
import { useAuth } from '@renderer/contexts/AuthContext'

export default function ToolsPage(): React.JSX.Element | null {
  const { status } = useAuth()
  const walletId = status?.selectedWalletId
  if (walletId == null) return null
  return <Tools key={walletId} walletId={walletId} />
}
