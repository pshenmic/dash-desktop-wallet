import { useEffect, useState } from "react";
import { RECEIVE_REFRESH_MS, ReceivePageType } from "@renderer/constants";
import { SURFACE_PANEL } from "@renderer/constants/surfaces";
import PageHeader from "@renderer/components/ui/PageHeader";
import PageTabs from "@renderer/components/ui/PageTabs";
import ReceiveAddressCard from "./ReceiveAddressCard";
import ShieldedReceiveCard from "./ShieldedReceiveCard";
import PlatformReceiveCard from "./PlatformReceiveCard";
import { useAuth } from "@renderer/contexts/AuthContext";
import { useI18n } from "@renderer/contexts/I18nContext";
import { useConnectionModeContext } from "@renderer/contexts/ConnectionModeContext";
import { API } from "@renderer/api";
import { useAsyncWithCache } from "@renderer/hooks/useAsyncWithCache";
import { useAdresses } from "@renderer/hooks/useAdresses";
import { refreshBalance } from "@renderer/hooks/useWalletBalance";
import SyncGateNotice from "@renderer/components/ui/SyncGateNotice";

export default function Receive({pageData}: {pageData: ReceivePageType}): React.JSX.Element {
  const [activeTab, setActiveTab] = useState('core')
  const { t } = useI18n()
  const { status } = useAuth()
  const { syncIncomplete } = useConnectionModeContext()
  const walletId = status?.selectedWalletId ?? undefined
  const { data: address } = useAsyncWithCache<string | null>(
    'receiveAddress',
    syncIncomplete ? undefined : walletId,
    () => API.getReceiveAddress(walletId!),
    null,
    { errorMessage: 'Failed to load receive address' }
  )
  const { receiving } = useAdresses(
    syncIncomplete ? undefined : walletId,
    RECEIVE_REFRESH_MS,
  )

  useEffect(() => {
    if (walletId === undefined || syncIncomplete) return
    const timer = setInterval(() => {
      refreshBalance(walletId)
    }, RECEIVE_REFRESH_MS)
    return () => clearInterval(timer)
  }, [syncIncomplete, walletId])

  const tabItems = [
    {
      value: 'core',
      label: pageData.tabs.core,
      content: syncIncomplete
        ? <SyncGateNotice />
        : <ReceiveAddressCard walletId={walletId} addresses={receiving} defaultAddress={address} />,
    },
    {
      value: 'platform',
      label: pageData.tabs.platform,
      content: <PlatformReceiveCard walletId={walletId} />,
    },
    {
      value: 'shielded',
      label: pageData.tabs.shielded,
      content: <ShieldedReceiveCard walletId={walletId} />,
    },
  ]

  return (
    <div className={`relative flex min-w-0 flex-col pb-12`}>
        <div className={"min-w-0 px-12"}>
          <PageHeader title={t('pages.receive.title')} subtitle={t('pages.receive.subtitle')} />
          <div className={`relative flex min-w-0 ${SURFACE_PANEL}`}>
            <PageTabs
              items={tabItems}
              value={activeTab}
              onValueChange={setActiveTab}
              className={"w-full min-w-0"}
            />
          </div>
        </div>
    </div>
  )
}
