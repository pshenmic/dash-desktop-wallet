import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { NodeInfo } from '@renderer/api/types'
import {
  Button,
  ChainSmallIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  LockIcon,
  ServerIcon,
  Text,
  WebIcon,
} from '@renderer/components/dash-ui-kit-extended'
import TransactionDetailToken from '@renderer/components/pages/transactions/TransactionDetailToken'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import StatusPill from '@renderer/components/ui/StatusPill'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import {
  TOOLS_DIVIDER_CLASS,
  TOOLS_INFO_COPY,
  TOOLS_SPEC_LABEL_CLASS,
  TOOLS_SPEC_ROW_CLASS,
  TOOLS_SPEC_VALUE_CLASS,
} from '@renderer/constants/tools'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { InformationTabProps } from '@renderer/types/Tools'
import { formatMasternodeRatio, formatUnixDate } from '@renderer/utils/tools'

function platformTone(status: NodeInfo['platformStatus']): StatusPillTone {
  if (status === 'ready') return StatusPillTone.Success
  if (status === 'unavailable') return StatusPillTone.Danger
  return StatusPillTone.Warning
}

function syncTone(phase: string): StatusPillTone {
  if (phase === 'synced') return StatusPillTone.Success
  if (phase === 'stopped' || phase === 'idle') return StatusPillTone.Inactive
  return StatusPillTone.Accent
}

function SpecRow({ label, value }: { label: string; value: React.ReactNode }): React.JSX.Element {
  return (
    <div className={TOOLS_SPEC_ROW_CLASS}>
      <span className={TOOLS_SPEC_LABEL_CLASS}>{label}</span>
      <span className={TOOLS_SPEC_VALUE_CLASS}>{value}</span>
    </div>
  )
}

export default function InformationTab({ walletId }: InformationTabProps): React.JSX.Element {
  const { status } = useAuth()
  const syncKey = `${status?.walletSync.phase ?? ''}:${status?.walletSync.tipHeight ?? 0}:${status?.walletSync.lockPeerCount ?? 0}:${status?.walletSync.peerCount ?? 0}`
  const [info, setInfo] = useState<NodeInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const next = await API.getNodeInfo(walletId)
      setInfo(next)
    } catch {
      setError(TOOLS_INFO_COPY.loadFailed)
    } finally {
      setLoading(false)
    }
  }, [walletId])

  useEffect(() => {
    void load()
  }, [load, syncKey])

  if (loading && !info) {
    return <ListSkeleton rows={4} rowClassName={'h-[4.25rem] rounded-[.875rem]'} />
  }

  if (error && !info) {
    return (
      <NoResults
        tone={NoResultsTone.Error}
        noResults={error}
        action={<RetryButton onRetry={() => void load()} />}
      />
    )
  }

  if (!info) return <></>

  return (
    <div className={'flex flex-col gap-5'}>
      <div className={'flex items-center justify-end'}>
        <Button
          type={'button'}
          size={'compact'}
          colorScheme={'lightBlue-mint'}
          onClick={() => void load()}
          className={'rounded-xl normal-case!'}
        >
          {TOOLS_INFO_COPY.refresh}
        </Button>
      </div>

      {info.topWarning && (
        <Alert
          tone={info.topWarning.code === 'prereleaseBuild' ? AlertTone.Info : AlertTone.Warning}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={info.topWarning.message}
        />
      )}

      <div className={'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
        <TransactionDetailToken
          icon={<InfoCircleIcon size={14} color={'currentColor'} className={'dash-text-primary'} />}
          label={TOOLS_INFO_COPY.clientSummary}
          value={<Text size={14} weight={'extrabold'} color={'brand'}>v{info.appVersion}</Text>}
        />
        <TransactionDetailToken
          icon={<WebIcon size={14} color={'currentColor'} className={'dash-text-primary'} />}
          label={TOOLS_INFO_COPY.networkSummary}
          value={<Text size={14} weight={'extrabold'} color={'brand'} className={'capitalize'}>{info.network}</Text>}
        />
        <TransactionDetailToken
          icon={<ChainSmallIcon size={14} color={'currentColor'} className={'dash-text-primary'} />}
          label={TOOLS_INFO_COPY.heightSummary}
          value={<Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>{info.tipHeight?.toLocaleString() ?? TOOLS_INFO_COPY.none}</Text>}
        />
        <TransactionDetailToken
          icon={<ServerIcon size={14} color={'currentColor'} className={'dash-text-primary'} />}
          label={TOOLS_INFO_COPY.peersSummary}
          value={<Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>{info.connectionsOut}</Text>}
        />
      </div>

      <div className={`flex flex-col ${SURFACE_SECTION}`}>
        <Text size={14} weight={'extrabold'} color={'brand'} className={'mb-1'}>
          {TOOLS_INFO_COPY.clientCard}
        </Text>
        <SpecRow label={TOOLS_INFO_COPY.appVersion} value={`v${info.appVersion}`} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.userAgent} value={<span className={'font-mono text-xs'}>{info.userAgent}</span>} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.protocol} value={info.protocolVersion} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow
          label={TOOLS_INFO_COPY.runtime}
          value={`Electron ${info.electronVersion} · Node ${info.nodeVersion}`}
        />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow
          label={TOOLS_INFO_COPY.dataDir}
          value={(
            <span className={'inline-flex items-center justify-end gap-2'}>
              <HighlightedIdentifier className={'font-mono text-xs break-all'}>{info.dataDir}</HighlightedIdentifier>
              <CopyButton text={info.dataDir} label={TOOLS_INFO_COPY.copyPath} className={'shrink-0'} />
            </span>
          )}
        />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.startupTime} value={formatUnixDate(info.startupTime)} />
      </div>

      <div className={`flex flex-col ${SURFACE_SECTION}`}>
        <Text size={14} weight={'extrabold'} color={'brand'} className={'mb-1'}>
          {TOOLS_INFO_COPY.blockchainCard}
        </Text>
        <SpecRow label={TOOLS_INFO_COPY.connectionMode} value={info.connectionType.toUpperCase()} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.peerMode} value={info.peerMode ?? TOOLS_INFO_COPY.none} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow
          label={TOOLS_INFO_COPY.syncPhase}
          value={<StatusPill tone={syncTone(info.syncPhase)}>{info.syncPhase}</StatusPill>}
        />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.tipHeight} value={info.tipHeight?.toLocaleString() ?? TOOLS_INFO_COPY.none} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.estimatedTip} value={info.estimatedChainHeight?.toLocaleString() ?? TOOLS_INFO_COPY.none} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.cfHeaders} value={info.cfheadersHeight?.toLocaleString() ?? TOOLS_INFO_COPY.none} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.cfScan} value={info.cfilterScanHeight?.toLocaleString() ?? TOOLS_INFO_COPY.none} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow
          label={TOOLS_INFO_COPY.chainLock}
          value={info.chainLockHeight != null ? (
            <span className={'inline-flex items-center gap-1.5'}>
              <LockIcon size={12} color={'currentColor'} className={'dash-text-primary'} />
              {info.chainLockHeight.toLocaleString()}
            </span>
          ) : TOOLS_INFO_COPY.none}
        />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.masternodes} value={formatMasternodeRatio(info.masternodes)} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.evonodes} value={formatMasternodeRatio(info.evonodes)} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow
          label={TOOLS_INFO_COPY.v24Active}
          value={info.v24Active == null ? TOOLS_INFO_COPY.none : info.v24Active ? TOOLS_INFO_COPY.yes : TOOLS_INFO_COPY.no}
        />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow
          label={TOOLS_INFO_COPY.bestBlockHash}
          value={info.tipHash ? (
            <span className={'inline-flex items-center justify-end gap-2'}>
              <HighlightedIdentifier className={'font-mono text-xs break-all'}>{info.tipHash}</HighlightedIdentifier>
              <CopyButton text={info.tipHash} label={TOOLS_INFO_COPY.copyHash} className={'shrink-0'} />
            </span>
          ) : TOOLS_INFO_COPY.none}
        />
      </div>

      <div className={`flex flex-col ${SURFACE_SECTION}`}>
        <Text size={14} weight={'extrabold'} color={'brand'} className={'mb-1'}>
          {TOOLS_INFO_COPY.platformCard}
        </Text>
        <SpecRow
          label={TOOLS_INFO_COPY.platformStatus}
          value={<StatusPill tone={platformTone(info.platformStatus)}>{info.platformStatus}</StatusPill>}
        />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow label={TOOLS_INFO_COPY.quorums} value={info.platformQuorumCount.toLocaleString()} />
        <div className={TOOLS_DIVIDER_CLASS} />
        <SpecRow
          label={TOOLS_INFO_COPY.dapiUrls}
          value={info.activeDapiUrls.length === 0 ? TOOLS_INFO_COPY.noDapiUrls : (
            <div className={'flex flex-col items-end gap-1.5'}>
              {info.activeDapiUrls.map(url => (
                <span key={url} className={'inline-flex items-center gap-1.5'}>
                  <HighlightedIdentifier className={'font-mono text-xs break-all'}>{url}</HighlightedIdentifier>
                  <CopyButton text={url} label={TOOLS_INFO_COPY.copyUrl} className={'shrink-0'} />
                </span>
              ))}
            </div>
          )}
        />
      </div>
    </div>
  )
}
