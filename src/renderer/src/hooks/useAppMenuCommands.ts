import { useEffect, useMemo, useRef } from 'react'
import { API } from '@renderer/api'
import { useNavigate } from 'react-router-dom'
import { navGroups } from '@renderer/constants'
import { NAV_ITEM_COMMANDS } from '@renderer/constants/appMenu'
import { DASHPAY_ROUTES } from '@renderer/constants/dashPay'
import { COINJOIN_ROUTE } from '@renderer/constants/coinjoin'
import { IDENTITIES_ROUTES } from '@renderer/constants/identities'
import { TOOLS_PARAMS, TOOLS_ROUTE } from '@renderer/constants/tools'
import { EXPLORE_PARAMS, EXPLORE_ROUTE } from '@renderer/constants/explore'
import { ExploreTab } from '@renderer/enums/Explore'
import { WALLETCONNECT_ROUTE } from '@renderer/constants/walletConnect'
import { ToolsTab } from '@renderer/enums/Tools'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { setDebugMode, useDebugMode } from '@renderer/hooks/useDebugMode'
import { setThemePreference, useThemePreference } from '@renderer/hooks/useThemeController'
import { setZoomPreference, useZoomPreference } from '@renderer/hooks/useZoomController'
import type { AppMenuCommand } from '@renderer/types/AppMenu'
import { setPsbtPrefill } from '@renderer/utils/psbtPrefill'
import { deriveHiddenMenuCommands } from '@renderer/utils/appMenu'
import { stepZoomPreference } from '@renderer/utils/zoom'

export function useAppMenuCommands(
  onOpenAbout: () => void,
  onOpenUri: () => void,
  onCheckForUpdates?: () => void,
  onOpenSupportReport?: () => void,
): void {
  const navigate = useNavigate()
  const { isAuthenticated, lock } = useAuth()

  const debugMode = useDebugMode()
  const themePreference = useThemePreference()
  const zoomPreference = useZoomPreference()
  const { isBalanceVisible, toggleBalanceVisibility } = useBalanceVisibility()

  const hiddenCommands = useMemo(
    () => deriveHiddenMenuCommands(navGroups, NAV_ITEM_COMMANDS, debugMode),
    [debugMode],
  )

  useEffect(() => {
    void window.appMenu?.setState({
      unlocked: isAuthenticated,
      advancedMode: debugMode,
      theme: themePreference,
      balancesHidden: !isBalanceVisible,
      hiddenCommands,
    })
  }, [isAuthenticated, debugMode, themePreference, isBalanceVisible, hiddenCommands])

  const handleCommandRef = useRef<(command: AppMenuCommand) => void>(() => {})
  handleCommandRef.current = (command: AppMenuCommand): void => {
    switch (command) {
      case 'lock-wallet':
        if (isAuthenticated) lock()
        return
      case 'open-uri':
        if (isAuthenticated) onOpenUri()
        return
      case 'load-psbt':
        if (isAuthenticated) {
          void API.openPsbtFile().then((file) => {
            if (file == null) return
            setPsbtPrefill({ input: file.bytes, label: file.name })
            navigate(`${TOOLS_ROUTE}?${TOOLS_PARAMS.tab}=${ToolsTab.Psbt}`)
          }).catch(() => {})
        }
        return
      case 'export-transactions':
        if (isAuthenticated) navigate('/transactions?export=1')
        return
      case 'open-settings':
        if (isAuthenticated) navigate('/settings')
        return
      case 'toggle-balances':
      case 'toggle-discreet-mode':
        if (isAuthenticated) toggleBalanceVisibility()
        return
      case 'theme-system':
        setThemePreference('system')
        return
      case 'theme-light':
        setThemePreference('light')
        return
      case 'theme-dark':
        setThemePreference('dark')
        return
      case 'zoom-in':
        setZoomPreference(stepZoomPreference(zoomPreference, 'in'))
        return
      case 'zoom-out':
        setZoomPreference(stepZoomPreference(zoomPreference, 'out'))
        return
      case 'zoom-reset':
        setZoomPreference(stepZoomPreference(zoomPreference, 'reset'))
        return
      case 'go-dashboard':
        if (isAuthenticated) navigate('/')
        return
      case 'go-transactions':
        if (isAuthenticated) navigate('/transactions')
        return
      case 'go-send':
        if (isAuthenticated) navigate('/send')
        return
      case 'go-receive':
        if (isAuthenticated) navigate('/receive')
        return
      case 'go-addresses':
        if (isAuthenticated) navigate('/addresses')
        return
      case 'go-identities':
        if (isAuthenticated) navigate(IDENTITIES_ROUTES.root)
        return
      case 'go-dashpay':
        if (isAuthenticated) navigate(DASHPAY_ROUTES.root)
        return
      case 'go-explore':
        if (isAuthenticated) navigate(EXPLORE_ROUTE)
        return
      case 'go-swap':
        if (isAuthenticated) navigate(`${EXPLORE_ROUTE}?${EXPLORE_PARAMS.tab}=${ExploreTab.Swap}`)
        return
      case 'go-coinjoin':
        if (isAuthenticated) navigate(COINJOIN_ROUTE)
        return
      case 'go-tools':
        if (isAuthenticated) navigate(TOOLS_ROUTE)
        return
      case 'tools-sign-verify':
        if (isAuthenticated) navigate(`${TOOLS_ROUTE}?${TOOLS_PARAMS.tab}=${ToolsTab.SignVerify}`)
        return
      case 'tools-psbt':
        if (isAuthenticated) navigate(`${TOOLS_ROUTE}?${TOOLS_PARAMS.tab}=${ToolsTab.Psbt}`)
        return
      case 'tools-console':
        if (isAuthenticated) navigate(`${TOOLS_ROUTE}?${TOOLS_PARAMS.tab}=${ToolsTab.Console}`)
        return
      case 'tools-information':
        if (isAuthenticated) navigate(`${TOOLS_ROUTE}?${TOOLS_PARAMS.tab}=${ToolsTab.Information}`)
        return
      case 'tools-peers':
        if (isAuthenticated) navigate(`${TOOLS_ROUTE}?${TOOLS_PARAMS.tab}=${ToolsTab.Peers}`)
        return
      case 'tools-repair':
        if (isAuthenticated) navigate(`${TOOLS_ROUTE}?${TOOLS_PARAMS.tab}=${ToolsTab.Repair}`)
        return
      case 'tools-address-book':
        if (isAuthenticated) navigate(`${TOOLS_ROUTE}?${TOOLS_PARAMS.tab}=${ToolsTab.AddressBook}`)
        return
      case 'tools-walletconnect':
        if (isAuthenticated) navigate(WALLETCONNECT_ROUTE)
        return
      case 'go-back':
        navigate(-1)
        return
      case 'go-forward':
        navigate(1)
        return
      case 'connection-settings':
        if (isAuthenticated) navigate('/connection-settings')
        return
      case 'application-logs':
        if (isAuthenticated) navigate('/settings/logs')
        return
      case 'toggle-advanced-mode':
        setDebugMode(!debugMode)
        return
      case 'check-for-updates':
        onCheckForUpdates?.()
        return
      case 'generate-support-report':
        onOpenSupportReport?.()
        return
      case 'about':
        onOpenAbout()
        return
    }
  }

  useEffect(() => {
    const unsubscribe = window.appMenu?.onCommand((command) => {
      handleCommandRef.current(command)
    })
    return () => {
      unsubscribe?.()
    }
  }, [])
}
