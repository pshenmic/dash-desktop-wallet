import { useCallback, useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { DetailedPeerInfo } from '@renderer/api/types'
import {
  Button,
  HighlightedIdentifier,
  InfoCircleIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import StatusPill from '@renderer/components/ui/StatusPill'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import {
  PEERS_SORT_COLUMNS,
  TOOLS_DIVIDER_CLASS,
  TOOLS_PEERS_COPY,
  TOOLS_SPEC_LABEL_CLASS,
  TOOLS_SPEC_ROW_CLASS,
  TOOLS_SPEC_VALUE_CLASS,
} from '@renderer/constants/tools'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { PeerSortKey, PeersTabProps, SortDirection } from '@renderer/types/Tools'
import { formatPeerBytes, formatPeerDuration, formatServicesHex, sortPeers } from '@renderer/utils/tools'

export default function PeersTab(_props: PeersTabProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? 'mainnet'
  const syncKey = `${status?.walletSync.lockPeerCount ?? 0}:${status?.walletSync.peerCount ?? 0}:${status?.walletSync.phase ?? ''}`

  const [peers, setPeers] = useState<DetailedPeerInfo[] | null>(null)
  const [connectionType, setConnectionType] = useState<'p2p' | 'rpc'>('rpc')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [rotating, setRotating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [sortKey, setSortKey] = useState<PeerSortKey>('pingMs')
  const [sortDir, setSortDir] = useState<SortDirection>('asc')
  const [selectedAddress, setSelectedAddress] = useState<string | null>(null)
  const [nowSecs, setNowSecs] = useState(() => Math.floor(Date.now() / 1000))

  const load = useCallback(async () => {
    setError(null)
    try {
      const [list, prefs] = await Promise.all([
        API.getDetailedPeers(network),
        API.getPreferences().catch(() => null),
      ])
      setPeers(list)
      if (prefs) setConnectionType(prefs.general.connectionType)
      setNowSecs(Math.floor(Date.now() / 1000))
    } catch {
      setError(TOOLS_PEERS_COPY.loadFailed)
    } finally {
      setLoading(false)
    }
  }, [network])

  useEffect(() => {
    void load()
  }, [load, syncKey])

  const handleSort = (key: PeerSortKey): void => {
    if (sortKey === key) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const handleRotate = async (): Promise<void> => {
    if (rotating) return
    setRotating(true)
    setNotice(null)
    setError(null)
    try {
      const dropped = await API.rotatePeers(network)
      setNotice(TOOLS_PEERS_COPY.rotatedNotice.replace('{count}', String(dropped)))
      setSelectedAddress(null)
      await load()
    } catch {
      setError(TOOLS_PEERS_COPY.rotateFailed)
    } finally {
      setRotating(false)
    }
  }

  const sortedPeers = useMemo(
    () => sortPeers(peers ?? [], sortKey, sortDir),
    [peers, sortKey, sortDir],
  )

  const selectedPeer = useMemo(
    () => sortedPeers.find(peer => peer.address === selectedAddress) ?? null,
    [sortedPeers, selectedAddress],
  )

  return (
    <div className={'flex flex-col gap-4'}>
      <div className={'flex flex-wrap items-center justify-between gap-3'}>
        <div className={'flex items-center gap-2'}>
          <Text size={14} weight={'extrabold'} color={'brand'}>{TOOLS_PEERS_COPY.title}</Text>
          <CustomBadge text={String(sortedPeers.length)} variant={'accent'} size={'xs'} />
        </div>
        <div className={'flex items-center gap-2'}>
          <Button
            type={'button'}
            size={'compact'}
            colorScheme={'lightBlue-mint'}
            onClick={() => void load()}
            className={'rounded-xl normal-case!'}
          >
            {TOOLS_PEERS_COPY.refresh}
          </Button>
          <Button
            type={'button'}
            size={'compact'}
            colorScheme={'primary'}
            disabled={rotating}
            onClick={() => void handleRotate()}
            className={'rounded-xl normal-case!'}
          >
            {rotating ? TOOLS_PEERS_COPY.rotating : TOOLS_PEERS_COPY.rotate}
          </Button>
        </div>
      </div>

      {connectionType === 'rpc' && (
        <Alert
          tone={AlertTone.Info}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={TOOLS_PEERS_COPY.rpcNotice}
        />
      )}

      {notice && (
        <Alert
          tone={AlertTone.Success}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={notice}
        />
      )}

      {error && (
        <Alert
          tone={AlertTone.Error}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={error}
          actions={<RetryButton onRetry={() => void load()} />}
        />
      )}

      {loading && peers === null ? (
        <ListSkeleton rows={4} rowClassName={'h-[3.25rem] rounded-[.875rem]'} />
      ) : sortedPeers.length === 0 ? (
        <NoResults
          tone={error ? NoResultsTone.Error : undefined}
          noResults={error ?? TOOLS_PEERS_COPY.empty}
        />
      ) : (
        <div className={`overflow-x-auto ${SURFACE_SECTION} p-0!`}>
          <table className={'w-full min-w-[780px] border-collapse text-left text-xs'}>
            <thead>
              <tr className={'border-b border-dash-primary-dark-blue/8 dark:border-white/10'}>
                {PEERS_SORT_COLUMNS.map(col => {
                  const active = sortKey === col.key
                  return (
                    <th
                      key={col.key}
                      className={`px-3.5 py-2.5 font-semibold text-dash-primary-dark-blue/50 dark:text-white/50 ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                    >
                      <button
                        type={'button'}
                        onClick={() => handleSort(col.key)}
                        className={`inline-flex cursor-pointer items-center gap-1 transition-colors hover:text-dash-primary-dark-blue dark:hover:text-white ${active ? 'text-dash-brand dark:text-dash-mint' : ''}`}
                      >
                        <span>{col.label}</span>
                        {active && <span>{sortDir === 'asc' ? '↑' : '↓'}</span>}
                      </button>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {sortedPeers.map(peer => {
                const isSelected = peer.address === selectedAddress
                return (
                  <tr
                    key={peer.address}
                    onClick={() => setSelectedAddress(prev => (prev === peer.address ? null : peer.address))}
                    className={`cursor-pointer border-b border-dash-primary-dark-blue/6 transition-colors last:border-b-0 dark:border-white/8 ${
                      isSelected
                        ? 'bg-dash-brand/8 dark:bg-dash-mint/10'
                        : 'hover:bg-dash-primary-dark-blue/4 dark:hover:bg-white/5'
                    }`}
                  >
                    <td className={'px-3.5 py-3 font-mono dash-text-default break-all'}>
                      {peer.address}
                    </td>
                    <td className={'px-3.5 py-3 capitalize dash-text-default'}>
                      {peer.direction}
                    </td>
                    <td className={'px-3.5 py-3 font-mono dash-text-default break-all'}>
                      {peer.userAgent ?? TOOLS_PEERS_COPY.none}
                    </td>
                    <td className={'px-3.5 py-3 text-right tabular-nums dash-text-default'}>
                      {peer.protocolVersion ?? TOOLS_PEERS_COPY.none}
                    </td>
                    <td className={'px-3.5 py-3 text-right tabular-nums dash-text-default'}>
                      {peer.startHeight?.toLocaleString() ?? TOOLS_PEERS_COPY.none}
                    </td>
                    <td className={'px-3.5 py-3 text-right tabular-nums dash-text-default'}>
                      {peer.pingMs != null ? `${peer.pingMs} ms` : TOOLS_PEERS_COPY.none}
                    </td>
                    <td className={'px-3.5 py-3 text-right tabular-nums dash-text-default'}>
                      {peer.connectedSince != null ? formatPeerDuration(nowSecs - peer.connectedSince) : TOOLS_PEERS_COPY.none}
                    </td>
                    <td className={'px-3.5 py-3 text-right tabular-nums dash-text-default'}>
                      {formatPeerBytes(peer.bytesSent)}
                    </td>
                    <td className={'px-3.5 py-3 text-right tabular-nums dash-text-default'}>
                      {formatPeerBytes(peer.bytesRecv)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedPeer && (
        <div className={`flex flex-col ${SURFACE_ROW} py-3!`}>
          <div className={'mb-1 flex items-center justify-between gap-2'}>
            <div className={'flex min-w-0 items-center gap-2'}>
              <Text size={14} weight={'extrabold'} color={'brand'}>{TOOLS_PEERS_COPY.detailTitle}</Text>
              <HighlightedIdentifier className={'font-mono text-xs break-all'}>
                {selectedPeer.address}
              </HighlightedIdentifier>
              <CopyButton text={selectedPeer.address} label={'Copy peer address'} className={'shrink-0'} />
            </div>
            <StatusPill tone={selectedPeer.supportsCompactFilters ? StatusPillTone.Success : StatusPillTone.Inactive}>
              {selectedPeer.supportsCompactFilters ? '+CF' : '-CF'}
            </StatusPill>
          </div>
          <div className={TOOLS_DIVIDER_CLASS} />
          <div className={TOOLS_SPEC_ROW_CLASS}>
            <span className={TOOLS_SPEC_LABEL_CLASS}>{TOOLS_PEERS_COPY.pool}</span>
            <span className={TOOLS_SPEC_VALUE_CLASS}>{selectedPeer.pool}</span>
          </div>
          <div className={TOOLS_DIVIDER_CLASS} />
          <div className={TOOLS_SPEC_ROW_CLASS}>
            <span className={TOOLS_SPEC_LABEL_CLASS}>{TOOLS_PEERS_COPY.services}</span>
            <span className={`${TOOLS_SPEC_VALUE_CLASS} font-mono text-xs`}>{formatServicesHex(selectedPeer.services)}</span>
          </div>
          <div className={TOOLS_DIVIDER_CLASS} />
          <div className={TOOLS_SPEC_ROW_CLASS}>
            <span className={TOOLS_SPEC_LABEL_CLASS}>{TOOLS_PEERS_COPY.compactFilters}</span>
            <span className={TOOLS_SPEC_VALUE_CLASS}>
              {selectedPeer.supportsCompactFilters ? TOOLS_PEERS_COPY.supported : TOOLS_PEERS_COPY.unsupported}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
