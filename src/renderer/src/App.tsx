import { useEffect, useState } from "react"
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom"
import TitleBar from "./components/titleBar/TitleBar"
import AboutModal from "./components/titleBar/AboutModal"
import OpenUriModal from "./components/modal/OpenUriModal"
import SupportReportModal from "./components/modal/SupportReportModal"
import TrezorPromptModal from "./components/modal/TrezorPromptModal"
import { useAppMenuCommands } from "./hooks/useAppMenuCommands"
import { API } from "./api"
import { DEEP_LINK_URI_STATE_KEY } from "./constants/uri"
import DashboardPage from "./pages/Dashboard"
import TransactionsPage from "./pages/Transactions"
import SendPage from "./pages/Send"
import Sidebar from "./components/sidebar"
import LoginPage from "./pages/auth/Login"
import ForgotPasswordPage from "./pages/auth/ForgotPassword"
import Layout from "./components/Layout"
import CreateWalletWrapper from "./pages/auth/CreateWalletWrapper"
import ReceivePage from "./pages/Receive"
import ShieldedPage from "./pages/Shielded"
import IdentitiesPage, { IdentitiesLayout } from "./pages/Identities"
import IdentityRegistrationPage from "./pages/IdentityRegistration"
import IdentityDetailPage from "./pages/IdentityDetail"
import IdentityAddKeysPage from "./pages/IdentityAddKeys"
import DashPayPage from "./pages/DashPay"
import DashPayRegisterUsernamePage from "./pages/DashPayRegisterUsername"
import DashPayAddContactPage from "./pages/DashPayAddContact"
import DaoPage from "./pages/Dao"
import ExplorePage from "./pages/Explore"
import CoinJoinPage from "./pages/CoinJoin"
import MasternodesPage from "./pages/Masternodes"
import ToolsPage from "./pages/Tools"
import WalletConnectPage from "./pages/WalletConnect"
import AddressesPage from "./pages/Addresses"
import SettingsPage from "./pages/Settings"
import LogsPage from "./pages/Logs"
import ConnectionSettingsPage from "./pages/ConnectionSettings"
import { useAuth } from "./contexts/AuthContext"
import { useDebugMode } from "./hooks/useDebugMode"
import { ConnectionModeProvider, useConnectionModeContext } from "./contexts/ConnectionModeContext"
import { useWarmupGate } from "./hooks/useWarmupGate"
import P2pWarmupScreen from "./components/pages/warmup/P2pWarmupScreen"
import { LOCK_FADE_MS } from "./constants"
import { DAO_ROUTE } from "./constants/dao"
import { EXPLORE_ROUTE } from "./constants/explore"
import { COINJOIN_ROUTE } from "./constants/coinjoin"
import { DASHPAY_ROUTES } from "./constants/dashPay"
import { IDENTITIES_ROUTES } from "./constants/identities"
import { MASTERNODES_ROUTE } from "./constants/masternodes"
import { TOOLS_ROUTE } from "./constants/tools"
import { WALLETCONNECT_ROUTE } from "./constants/walletConnect"

function AppContent(): React.JSX.Element {
  const { isAuthenticated, isLockingOut } = useAuth()
  const connectionMode = useConnectionModeContext()
  const location = useLocation()
  const navigate = useNavigate()
  const debugMode = useDebugMode()
  const warmup = useWarmupGate(location.pathname)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [openUriOpen, setOpenUriOpen] = useState(false)
  const [supportReportOpen, setSupportReportOpen] = useState(false)
  const [pendingDeepLink, setPendingDeepLink] = useState<string | null>(null)

  useAppMenuCommands(
    () => setAboutOpen(true),
    () => setOpenUriOpen(true),
    () => navigate('/settings?checkUpdates=1'),
    () => setSupportReportOpen(true),
  )

  const routePaymentUri = (uri: string): void => {
    navigate('/send', { state: { [DEEP_LINK_URI_STATE_KEY]: uri } })
  }

  useEffect(() => {
    const unsubscribe = API.onDeepLinkUri((uri) => {
      if (isAuthenticated) {
        routePaymentUri(uri)
      } else {
        setPendingDeepLink(uri)
      }
    })
    return () => { unsubscribe() }
  }, [isAuthenticated])

  useEffect(() => {
    if (isAuthenticated && pendingDeepLink) {
      const uri = pendingDeepLink
      setPendingDeepLink(null)
      routePaymentUri(uri)
    }
  }, [isAuthenticated, pendingDeepLink])

  let content: React.JSX.Element
  if (location.pathname === '/create-wallet') {
    content = (
      <Routes>
        <Route path="/create-wallet" element={<CreateWalletWrapper />} />
      </Routes>
    )
  } else if (!isAuthenticated) {
    content = (
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )
  } else if (!connectionMode.ready) {
    content = <></>
  } else if (warmup.phase === 'active' && location.pathname === '/connection-settings') {
    content = (
      <div
        className={`h-[var(--app-vh)] overflow-auto pt-12 transition-opacity ease-out ${isLockingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
        style={{ transitionDuration: `${LOCK_FADE_MS}ms` }}
      >
        <ConnectionSettingsPage />
      </div>
    )
  } else {
    content = (
      <>
        {warmup.shouldMountShellUnderneath && (
          <div
            className={`flex transition-opacity ease-out ${isLockingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
            style={{ transitionDuration: `${LOCK_FADE_MS}ms` }}
          >
            <Sidebar />
            <Layout>
              <Routes>
                <Route path={"/"} element={<DashboardPage />} />
                <Route path={"/transactions"} element={<TransactionsPage />} />
                <Route path={"/send"} element={<SendPage />} />
                <Route path={"/receive"} element={<ReceivePage />} />
                <Route path={"/shielded"} element={debugMode ? <ShieldedPage /> : <Navigate to={"/"} replace />} />
                <Route path={"/shield"} element={<Navigate to={"/send?from=platformAddress&to=shielded"} replace />} />
                <Route path={"/send-private"} element={<Navigate to={"/send?from=shielded&to=shielded"} replace />} />
                <Route path={"/unshield"} element={<Navigate to={"/send?from=shielded&to=platformAddress"} replace />} />
                <Route path={"/withdraw-l1"} element={<Navigate to={"/send?from=shielded&to=coreAddress"} replace />} />
                <Route path={"/addresses"} element={<AddressesPage />} />
                <Route path={IDENTITIES_ROUTES.root} element={<IdentitiesLayout />}>
                  <Route index element={<IdentitiesPage />} />
                  <Route path={IDENTITIES_ROUTES.register} element={<IdentityRegistrationPage />} />
                  <Route path={IDENTITIES_ROUTES.identity} element={<IdentityDetailPage />} />
                  <Route path={IDENTITIES_ROUTES.addKeys} element={<IdentityAddKeysPage />} />
                </Route>
                <Route path={DASHPAY_ROUTES.root} element={<DashPayPage />} />
                <Route path={DASHPAY_ROUTES.registerUsername} element={<DashPayRegisterUsernamePage />} />
                <Route path={DASHPAY_ROUTES.addContact} element={<DashPayAddContactPage />} />
                <Route path={MASTERNODES_ROUTE} element={<MasternodesPage />} />
                <Route path={DAO_ROUTE} element={<DaoPage />} />
                <Route path={EXPLORE_ROUTE} element={<ExplorePage />} />
                <Route path={COINJOIN_ROUTE} element={<CoinJoinPage />} />
                <Route path={TOOLS_ROUTE} element={<ToolsPage />} />
                <Route path={WALLETCONNECT_ROUTE} element={<WalletConnectPage />} />
                <Route path={"/settings"} element={<SettingsPage />} />
                <Route path={"/settings/logs"} element={<LogsPage />} />
                <Route path={"/connection-settings"} element={<ConnectionSettingsPage />} />
              </Routes>
            </Layout>
          </div>
        )}
        {warmup.showOverlay && <P2pWarmupScreen gatePhase={warmup.phase} />}
      </>
    )
  }

  return (
    <div className="flex flex-col h-dvh overflow-hidden">
      <TitleBar />
      <div className="relative flex-1 min-h-0 h-[var(--app-vh)] overflow-y-auto overflow-x-hidden">
        {content}
      </div>
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <SupportReportModal open={supportReportOpen} onClose={() => setSupportReportOpen(false)} />
      <OpenUriModal
        open={openUriOpen && isAuthenticated}
        onClose={() => setOpenUriOpen(false)}
        onOpenUri={routePaymentUri}
      />
      <TrezorPromptModal />
    </div>
  )
}

function App(): React.JSX.Element {
  return (
    <ConnectionModeProvider>
      <AppContent />
    </ConnectionModeProvider>
  )
}

export default App
