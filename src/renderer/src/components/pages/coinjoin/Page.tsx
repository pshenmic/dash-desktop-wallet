import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Button,
  CircleProcessIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  Input,
  SettingsIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import PageHeader from '@renderer/components/ui/PageHeader'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import StatusPill from '@renderer/components/ui/StatusPill'
import { toast } from '@renderer/components/ui/Toast'
import {
  COINJOIN_COPY,
  COINJOIN_POOL_MESSAGE_LABELS,
  COINJOIN_POOL_STATE_LABELS,
  COINJOIN_POOL_STATE_TONES,
  COINJOIN_SPEC_ROWS,
  COINJOIN_STATE_LABELS,
  COINJOIN_STATE_TONES,
} from '@renderer/constants/coinjoin'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { SETTINGS_INLINE_INPUT } from '@renderer/constants/settingsControls'
import { SURFACE_PANEL, SURFACE_ROW } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useCoinJoin } from '@renderer/hooks/useCoinJoin'
import { useFiat } from '@renderer/hooks/useFiat'
import { davToDash } from '@renderer/utils/balance'
import { formatCoinJoinPercent, formatCoinJoinRounds, validateCoinJoinSettingsForm } from '@renderer/utils/coinjoin'
import { getErrorMessage } from '@renderer/utils/error'
import CoinJoinExplainerModal from './CoinJoinExplainerModal'
import MoveMixedModal from './MoveMixedModal'
import StartMixingModal from './StartMixingModal'

const DUFFS_PER_DASH_NUM = 100_000_000n

export default function CoinJoinPageView({ walletId }: { walletId: string }): React.JSX.Element {
  const navigate = useNavigate()
  const { status: appStatus } = useAuth()
  const network = appStatus?.network ?? 'mainnet'
  const { format: formatFiat, rateReady } = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const { status, loading, error, refresh, updateSettings, startMixing, stopMixing } = useCoinJoin(walletId)

  const [explainerOpen, setExplainerOpen] = useState(false)
  const [startModalOpen, setStartModalOpen] = useState(false)
  const [moveModalOpen, setMoveModalOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const [quickTargetDash, setQuickTargetDash] = useState('1000')
  const [quickRounds, setQuickRounds] = useState('4')

  useEffect(() => {
    if (!status) return
    setQuickTargetDash(String(status.settings.targetAmountDuffs / DUFFS_PER_DASH_NUM))
    setQuickRounds(String(status.settings.targetRounds))
  }, [status?.settings.targetAmountDuffs, status?.settings.targetRounds])

  const handleEnable = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await updateSettings({ enabled: true })
      toast.success('CoinJoin enabled.')
    } catch (err) {
      toast.error(`**Could not enable CoinJoin** ${getErrorMessage(err)}`)
    } finally {
      setBusy(false)
    }
  }

  const handleStop = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await stopMixing()
      toast.success('CoinJoin mixing stopped.')
    } catch (err) {
      toast.error(`**Could not stop mixing** ${getErrorMessage(err)}`)
    } finally {
      setBusy(false)
    }
  }

  const handleQuickSave = async (): Promise<void> => {
    if (!status || busy) return
    const targetDash = Number(quickTargetDash.trim())
    const targetRounds = Number(quickRounds.trim())
    const validationError = validateCoinJoinSettingsForm({
      targetRounds,
      targetDash,
      parallelSessions: status.settings.parallelSessions,
    })
    if (validationError) {
      toast.error(`**Invalid settings** ${validationError}`)
      return
    }
    setBusy(true)
    try {
      await updateSettings({
        targetRounds,
        targetAmountDuffs: BigInt(targetDash) * DUFFS_PER_DASH_NUM,
      })
      toast.success('Mixing targets updated.')
    } catch (err) {
      toast.error(`**Update failed** ${getErrorMessage(err)}`)
    } finally {
      setBusy(false)
    }
  }

  const isDisabled = !status?.settings.enabled
  const isMixing = status?.state === 'mixing'
  const overallPercent = status?.progress.overallPercent ?? 0
  const canStart = Boolean(
    status &&
    status.settings.enabled &&
    status.connectionMode === 'p2p' &&
    status.minimumBalanceMet &&
    !isMixing,
  )

  return (
    <div className="relative flex flex-col px-12 pb-12">
      <PageHeader
        title={PAGE_HEADERS.coinjoin.title}
        subtitle={PAGE_HEADERS.coinjoin.subtitle}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExplainerOpen(true)}
              className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-xl bg-dash-brand/12 px-3 text-sm font-medium text-dash-brand transition-colors hover:bg-dash-brand/18 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18"
            >
              {COINJOIN_COPY.howItWorks}
            </button>
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-xl bg-dash-primary-dark-blue/6 px-3 text-sm font-medium dash-text-default transition-colors hover:bg-dash-primary-dark-blue/10 dark:bg-white/8 dark:hover:bg-white/12"
            >
              <SettingsIcon size={13} color="currentColor" />
              {COINJOIN_COPY.settingsAction}
            </button>
          </div>
        }
      />

      {error && (
        <Alert
          tone={AlertTone.Error}
          icon={<InfoCircleIcon size={16} color="currentColor" />}
          title="Status unavailable"
          description={error}
          className="mb-4"
        />
      )}

      {loading && !status ? (
        <div className={`${SURFACE_PANEL} flex items-center justify-center py-14`}>
          <Text size={14} color="brand" opacity={50}>Loading CoinJoin…</Text>
        </div>
      ) : isDisabled ? (
        <div className={`${SURFACE_PANEL} mx-auto flex w-full max-w-2xl flex-col gap-5 p-6!`}>
          <div className="flex items-center gap-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-dash-brand/12 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint">
              <CircleProcessIcon size={20} color="currentColor" />
            </div>
            <div className="flex flex-col gap-0.5">
              <Text size={20} weight="bold" color="brand" className="tracking-[-0.02em]">
                {COINJOIN_COPY.setupTitle}
              </Text>
              <Text size={12} color="brand" opacity={50}>
                {COINJOIN_COPY.setupDescription}
              </Text>
            </div>
          </div>

          <div className="h-px bg-dash-primary-dark-blue/10 dark:bg-white/12" />

          <div className="flex flex-col gap-3">
            {COINJOIN_SPEC_ROWS.map((row, index) => (
              <div key={row.label} className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-4">
                  <Text size={14} color="brand" opacity={50}>{row.label}</Text>
                  <Text size={14} weight="bold" color="brand" className="tabular-nums">{row.value}</Text>
                </div>
                {index < COINJOIN_SPEC_ROWS.length - 1 && (
                  <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />
                )}
              </div>
            ))}
          </div>

          {status?.connectionMode === 'rpc' && (
            <Alert
              tone={AlertTone.Warning}
              icon={<InfoCircleIcon size={16} color="currentColor" />}
              title={COINJOIN_COPY.rpcModeTitle}
              description={COINJOIN_COPY.rpcModeDescription}
              actions={
                <Button
                  type="button"
                  size="compact"
                  colorScheme="lightBlue-mint"
                  onClick={() => navigate('/connection-settings')}
                  className="rounded-xl"
                >
                  Open Connection Settings
                </Button>
              }
            />
          )}

          {status && !status.minimumBalanceMet && (
            <Alert
              tone={AlertTone.Info}
              icon={<InfoCircleIcon size={16} color="currentColor" />}
              title={COINJOIN_COPY.lowBalanceTitle}
              description={COINJOIN_COPY.lowBalanceDescription}
            />
          )}

          <div className="flex flex-col gap-2 pt-1">
            <Button
              type="button"
              colorScheme="brand"
              disabled={busy}
              onClick={() => { void handleEnable() }}
              className="h-11 w-full rounded-2xl text-sm font-semibold"
            >
              {busy ? 'Enabling…' : COINJOIN_COPY.enableCta}
            </Button>
            <Button
              type="button"
              variant="outline"
              colorScheme="primary-light"
              onClick={() => setExplainerOpen(true)}
              className="h-10 w-full rounded-2xl text-sm font-medium"
            >
              {COINJOIN_COPY.howItWorks}
            </Button>
          </div>
        </div>
      ) : status && (
        <div className="flex flex-col gap-5">
          {status.connectionMode === 'rpc' && (
            <Alert
              tone={AlertTone.Warning}
              icon={<InfoCircleIcon size={16} color="currentColor" />}
              title={COINJOIN_COPY.rpcModeTitle}
              description={COINJOIN_COPY.rpcModeDescription}
              actions={
                <Button
                  type="button"
                  size="compact"
                  colorScheme="lightBlue-mint"
                  onClick={() => navigate('/connection-settings')}
                  className="rounded-xl"
                >
                  Connection Settings
                </Button>
              }
            />
          )}

          {!status.minimumBalanceMet && (
            <Alert
              tone={AlertTone.Warning}
              icon={<InfoCircleIcon size={16} color="currentColor" />}
              title={COINJOIN_COPY.lowBalanceTitle}
              description={COINJOIN_COPY.lowBalanceDescription}
            />
          )}

          <div className={`${SURFACE_PANEL} flex flex-col gap-5 p-6!`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2.5">
                  <StatusPill tone={COINJOIN_STATE_TONES[status.state]}>
                    {COINJOIN_STATE_LABELS[status.state]}
                  </StatusPill>
                  <Text size={12} color="brand" opacity={50}>{status.statusMessage}</Text>
                </div>
                <div className="flex items-baseline gap-2.5">
                  <SensitiveValue hidden={!isBalanceVisible} size="hero">
                    <span className="text-3xl font-semibold tracking-[-0.03em] tabular-nums dash-text-default">
                      {`${davToDash(status.balances.mixedDuffs)} DASH`}
                    </span>
                  </SensitiveValue>
                  {rateReady && (
                    <SensitiveValue hidden={!isBalanceVisible} size="subtext">
                      <span className="text-sm font-medium text-dash-primary-dark-blue/48 dark:text-white/48 tabular-nums">
                        {formatFiat(status.balances.mixedDuffs)}
                      </span>
                    </SensitiveValue>
                  )}
                </div>
                <Text size={12} color="brand" opacity={50}>{COINJOIN_COPY.mixedLabel}</Text>
              </div>

              <div className="flex flex-col items-end gap-1">
                <span className="text-4xl font-semibold tracking-[-0.04em] tabular-nums text-dash-brand dark:text-dash-mint">
                  {formatCoinJoinPercent(overallPercent)}
                </span>
                <Text size={12} color="brand" opacity={50}>
                  {`${COINJOIN_COPY.avgRoundsLabel}: ${formatCoinJoinRounds(status.averageRounds, status.settings.targetRounds)}`}
                </Text>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-dash-primary-dark-blue/8 dark:bg-white/10">
                <div
                  className={`h-full rounded-full bg-dash-brand transition-[width] duration-500 ease-out dark:bg-dash-mint ${isMixing ? 'animate-pulse' : ''}`}
                  style={{ width: `${Math.max(0, Math.min(100, overallPercent))}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-dash-primary-dark-blue/55 dark:text-white/55">
                <span className="tabular-nums">{`${COINJOIN_COPY.denominatedLabel} ${formatCoinJoinPercent(status.progress.denominatedPercent)}`}</span>
                <span className="tabular-nums">{`${COINJOIN_COPY.partialLabel} ${formatCoinJoinPercent(status.progress.partiallyMixedPercent)}`}</span>
                <span className="tabular-nums">{`${COINJOIN_COPY.mixedLabel} ${formatCoinJoinPercent(status.progress.mixedPercent)}`}</span>
              </div>
            </div>

            <div className="h-px bg-dash-primary-dark-blue/10 dark:bg-white/12" />

            <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col gap-0.5">
                <Text size={12} color="brand" opacity={50}>{COINJOIN_COPY.totalLabel}</Text>
                <SensitiveValue hidden={!isBalanceVisible} size="subtext">
                  <span className="text-sm font-semibold tabular-nums dash-text-default">
                    {`${davToDash(status.balances.totalDuffs)} DASH`}
                  </span>
                </SensitiveValue>
              </div>
              <div className="flex flex-col gap-0.5">
                <Text size={12} color="brand" opacity={50}>{COINJOIN_COPY.unmixedLabel}</Text>
                <SensitiveValue hidden={!isBalanceVisible} size="subtext">
                  <span className="text-sm font-semibold tabular-nums dash-text-default">
                    {`${davToDash(status.balances.unmixedDuffs)} DASH`}
                  </span>
                </SensitiveValue>
              </div>
              <div className="flex flex-col gap-0.5">
                <Text size={12} color="brand" opacity={50}>{COINJOIN_COPY.targetLabel}</Text>
                <Text size={14} weight="bold" color="brand" className="tabular-nums">
                  {`${(status.settings.targetAmountDuffs / DUFFS_PER_DASH_NUM).toLocaleString()} DASH / ${status.settings.targetRounds}r`}
                </Text>
              </div>
              <div className="flex flex-col gap-0.5">
                <Text size={12} color="brand" opacity={50}>{COINJOIN_COPY.queueLabel}</Text>
                <Text size={14} weight="bold" color="brand" className="tabular-nums">
                  {status.queueSize}
                </Text>
              </div>
            </div>

            <div className="h-px bg-dash-primary-dark-blue/10 dark:bg-white/12" />

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="coinjoin-quick-target" className="text-xs font-medium text-dash-primary-dark-blue/55 dark:text-white/55">
                    {COINJOIN_COPY.quickTargetLabel}
                  </label>
                  <Input
                    id="coinjoin-quick-target"
                    type="number"
                    min={2}
                    max={21000000}
                    value={quickTargetDash}
                    variant="filled"
                    colorScheme="light"
                    onChange={e => setQuickTargetDash(e.target.value)}
                    className={`w-32 ${SETTINGS_INLINE_INPUT}`}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="coinjoin-quick-rounds" className="text-xs font-medium text-dash-primary-dark-blue/55 dark:text-white/55">
                    {COINJOIN_COPY.quickRoundsLabel}
                  </label>
                  <Input
                    id="coinjoin-quick-rounds"
                    type="number"
                    min={2}
                    max={16}
                    value={quickRounds}
                    variant="filled"
                    colorScheme="light"
                    onChange={e => setQuickRounds(e.target.value)}
                    className={`w-24 ${SETTINGS_INLINE_INPUT}`}
                  />
                </div>
                <Button
                  type="button"
                  size="compact"
                  variant="solid"
                  colorScheme="primary-light"
                  disabled={busy}
                  onClick={() => { void handleQuickSave() }}
                  className="h-10 rounded-xl px-4"
                >
                  {COINJOIN_COPY.saveQuick}
                </Button>
              </div>

              <div className="flex items-center gap-2.5">
                {status.balances.mixedDuffs > 0n && (
                  <Button
                    type="button"
                    variant="outline"
                    colorScheme="primary-light"
                    onClick={() => setMoveModalOpen(true)}
                    className="h-10 rounded-2xl px-4 text-sm font-medium"
                  >
                    {COINJOIN_COPY.moveMixed}
                  </Button>
                )}
                {isMixing ? (
                  <Button
                    type="button"
                    variant="outline"
                    colorScheme="red"
                    disabled={busy}
                    onClick={() => { void handleStop() }}
                    className="h-10 rounded-2xl px-6 text-sm font-semibold"
                  >
                    {busy ? 'Stopping…' : COINJOIN_COPY.stopMixing}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    colorScheme="brand"
                    disabled={!canStart || busy}
                    onClick={() => setStartModalOpen(true)}
                    className="h-10 rounded-2xl px-6 text-sm font-semibold"
                  >
                    {COINJOIN_COPY.startMixing}
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className={`${SURFACE_PANEL} flex flex-col gap-4 p-6!`}>
            <div className="flex items-center justify-between border-b border-dash-primary-dark-blue/10 pb-3 dark:border-white/12">
              <div className="flex items-center gap-2.5">
                <Text size={18} weight="medium" color="brand" className="tracking-[-0.02em]">
                  {COINJOIN_COPY.sessionsTitle}
                </Text>
                <span className="min-w-7 rounded-full bg-dash-brand/12 px-2 py-0.5 text-center text-xs font-semibold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint">
                  {status.sessions.length}
                </span>
              </div>
              {status.submittedDenominations.length > 0 && (
                <Text size={12} color="brand" opacity={50} className="tabular-nums">
                  {status.submittedDenominations.map(d => `${davToDash(d)}`).join(' · ')}
                </Text>
              )}
            </div>

            {status.sessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1 py-10">
                <Text size={14} color="brand" opacity={50}>{COINJOIN_COPY.sessionsEmpty}</Text>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {status.sessions.map(session => (
                  <div
                    key={`${session.sessionId}-${session.proTxHash}`}
                    className={`${SURFACE_ROW} flex flex-col gap-2 py-3!`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <StatusPill tone={COINJOIN_POOL_STATE_TONES[session.state]}>
                          {COINJOIN_POOL_STATE_LABELS[session.state]}
                        </StatusPill>
                        <Text size={14} weight="bold" color="brand" className="tabular-nums">
                          {session.service ?? `Session #${session.sessionId}`}
                        </Text>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <span className="tabular-nums text-dash-primary-dark-blue/70 dark:text-white/70">
                          {session.denominationDuffs !== null ? `${davToDash(session.denominationDuffs)} DASH` : '—'}
                        </span>
                        <span className="tabular-nums text-dash-primary-dark-blue/55 dark:text-white/55">
                          {`Round ${session.round}/${status.settings.targetRounds}`}
                        </span>
                        <span className="text-dash-primary-dark-blue/55 dark:text-white/55">
                          {session.lastMessage ? COINJOIN_POOL_MESSAGE_LABELS[session.lastMessage] : '—'}
                        </span>
                      </div>
                    </div>
                    {session.proTxHash && (
                      <HighlightedIdentifier className="text-xs break-all text-dash-primary-dark-blue/60 dark:text-white/60">
                        {session.proTxHash}
                      </HighlightedIdentifier>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <CoinJoinExplainerModal open={explainerOpen} onClose={() => setExplainerOpen(false)} />
      <StartMixingModal
        open={startModalOpen}
        onClose={() => setStartModalOpen(false)}
        onSubmit={async password => {
          await startMixing(password)
          toast.success('CoinJoin mixing started.')
        }}
      />
      <MoveMixedModal
        open={moveModalOpen}
        walletId={walletId}
        network={network}
        onClose={() => setMoveModalOpen(false)}
        onMoved={refresh}
      />
    </div>
  )
}
