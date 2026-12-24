import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { BuyProvider } from '@renderer/api/types'
import {
  Button,
  ChevronIcon,
  CopyIcon,
  CurrencySwapIcon,
  ExternalLinkIcon,
  HighlightedIdentifier,
} from '@renderer/components/dash-ui-kit-extended'
import { toast } from '@renderer/components/ui/Toast'
import { BUY_DASH_OPTIONS, EXPLORE_COPY } from '@renderer/constants/explore'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import type { BuyDashTabProps } from '@renderer/types/Explore'

export default function BuyDashTab({
  walletId,
  onFindAtms,
  onOpenSwap,
}: BuyDashTabProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? 'mainnet'
  const isTestnet = network === 'testnet'
  const [receiveAddress, setReceiveAddress] = useState<string | null>(null)
  const [busy, setBusy] = useState<BuyProvider | null>(null)

  useEffect(() => {
    let cancelled = false
    void API.getReceiveAddress(walletId)
      .then((addr) => {
        if (!cancelled) setReceiveAddress(addr)
      })
      .catch(() => {
        if (!cancelled) setReceiveAddress(null)
      })
    return () => {
      cancelled = true
    }
  }, [walletId])

  const copyAddress = async (addr: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(addr)
      return true
    } catch {
      return false
    }
  }

  const openProvider = async (provider: BuyProvider, label: string): Promise<void> => {
    setBusy(provider)
    try {
      const addr = receiveAddress ?? await API.getReceiveAddress(walletId).catch(() => null)
      if (addr) {
        const copied = await copyAddress(addr)
        if (copied) {
          toast.success(`Address copied for ${label}`)
        }
      }
      await API.openBuyDashProvider(provider, network)
    } catch {
      toast.error(`Could not open ${label}`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className={'flex flex-col gap-5'}>
      {/* Swap Hero */}
      <div className={`flex flex-wrap items-center justify-between gap-4 border border-dash-brand/14 bg-dash-brand/6 dark:border-dash-mint/18 dark:bg-dash-mint/8 ${SURFACE_SECTION}`}>
        <div className={'flex items-center gap-3.5'}>
          <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'}>
            <CurrencySwapIcon size={18} color={'currentColor'} />
          </span>
          <div className={'flex flex-col'}>
            <span className={'text-base font-semibold dash-text-default'}>
              {EXPLORE_COPY.swapTitle}
            </span>
            <span className={'text-xs text-dash-primary-dark-blue/60 dark:text-white/60'}>
              {EXPLORE_COPY.swapSubtitle}
            </span>
          </div>
        </div>
        <Button
          type={'button'}
          size={'sm'}
          colorScheme={'brand'}
          onClick={onOpenSwap}
          className={'h-9 rounded-xl px-4'}
        >
          {EXPLORE_COPY.swapAction}
        </Button>
      </div>

      {/* Receive address bar (full identifier, never truncated) */}
      {receiveAddress && (
        <div className={`flex flex-wrap items-center justify-between gap-3 ${SURFACE_ROW}`}>
          <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
            <span className={'text-[11px] font-semibold tracking-wide text-dash-primary-dark-blue/45 uppercase dark:text-white/45'}>
              {EXPLORE_COPY.receiveAddressLabel}
            </span>
            <span className={'break-all font-mono text-xs dash-text-default'}>
              <HighlightedIdentifier>{receiveAddress}</HighlightedIdentifier>
            </span>
          </div>
          <button
            type={'button'}
            onClick={() => {
              void copyAddress(receiveAddress).then((ok) => {
                if (ok) toast.success('Address copied')
              })
            }}
            className={'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-dash-brand/10 px-2.5 text-xs font-medium text-dash-brand transition-colors hover:bg-dash-brand/16 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
          >
            <CopyIcon size={12} color={'currentColor'} />
            Copy
          </button>
        </div>
      )}

      {/* Testnet Faucet */}
      {isTestnet && (
        <div className={`flex flex-wrap items-center justify-between gap-4 ${SURFACE_SECTION}`}>
          <span className={'text-sm font-semibold dash-text-default'}>
            {EXPLORE_COPY.faucetTitle}
          </span>
          <Button
            type={'button'}
            size={'sm'}
            colorScheme={'lightBlue-mint'}
            disabled={busy !== null}
            onClick={() => void openProvider('faucet', EXPLORE_COPY.faucetTitle)}
            className={'h-8 gap-1.5 rounded-xl px-3.5'}
          >
            <ExternalLinkIcon size={11} color={'currentColor'} />
            {EXPLORE_COPY.faucetAction}
          </Button>
        </div>
      )}

      {/* Providers list (40x40 icon rows) */}
      <div className={'flex flex-col gap-2'}>
        <span className={'text-xs font-semibold tracking-wide text-dash-primary-dark-blue/50 uppercase dark:text-white/50'}>
          {EXPLORE_COPY.providersTitle}
        </span>
        <div className={'flex flex-col gap-2'}>
          {BUY_DASH_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type={'button'}
              disabled={busy !== null}
              onClick={() => void openProvider(opt.id, opt.name)}
              className={`flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:bg-dash-primary-dark-blue/4 disabled:opacity-50 dark:hover:bg-white/6 ${SURFACE_ROW}`}
            >
              <div className={'flex items-center gap-3'}>
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${opt.accentClass}`}>
                  {opt.badgeText}
                </span>
                <div className={'flex flex-col'}>
                  <span className={'text-sm font-semibold dash-text-default'}>{opt.name}</span>
                  <span className={'text-xs text-dash-primary-dark-blue/55 dark:text-white/55'}>{opt.hint}</span>
                </div>
              </div>
              <ExternalLinkIcon size={13} color={'currentColor'} className={'shrink-0 text-dash-primary-dark-blue/40 dark:text-white/40'} />
            </button>
          ))}
        </div>
      </div>

      <div className={'h-px w-full bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

      {/* Find ATMs shortcut */}
      <button
        type={'button'}
        onClick={onFindAtms}
        className={`flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:bg-dash-primary-dark-blue/4 dark:hover:bg-white/6 ${SURFACE_ROW}`}
      >
        <div className={'flex items-center gap-3'}>
          <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/12 text-xs font-bold text-dash-brand dark:bg-dash-mint/14 dark:text-dash-mint'}>
            ATM
          </span>
          <span className={'text-sm font-semibold dash-text-default'}>
            {EXPLORE_COPY.atmsShortcutTitle}
          </span>
        </div>
        <div className={'flex items-center gap-1.5 text-xs font-medium text-dash-brand dark:text-dash-mint'}>
          <span>{EXPLORE_COPY.atmsShortcutAction}</span>
          <ChevronIcon size={11} color={'currentColor'} className={'-rotate-90'} />
        </div>
      </button>
    </div>
  )
}
