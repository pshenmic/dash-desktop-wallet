import { useState } from 'react'
import { API } from '@renderer/api'
import type { WalletConnectPendingRequestDto, WalletConnectProposalDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import {
  ExclamationIcon,
  QrCodeIcon,
  SettingsIcon,
  WalletConnectIcon,
} from '@renderer/components/dash-ui-kit-extended/icons'
import QrScanModal from '@renderer/components/modal/QrScanModal'
import Alert from '@renderer/components/ui/Alert'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import PageHeader from '@renderer/components/ui/PageHeader'
import StatusPill from '@renderer/components/ui/StatusPill'
import { toast } from '@renderer/components/ui/Toast'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { FIELD_COMPACT, SURFACE_PANEL, SURFACE_ROW } from '@renderer/constants/surfaces'
import { WALLETCONNECT_COPY } from '@renderer/constants/walletConnect'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import { useWalletConnect } from '@renderer/hooks/useWalletConnect'
import type { WalletConnectPageProps } from '@renderer/types/WalletConnect'
import {
  chainDisplayName,
  formatSessionExpiry,
  isPlausiblePairingUri,
  methodDisplayName,
  peerInitial,
  verifyBadgeMeta,
} from '@renderer/utils/walletConnect'
import WalletConnectAppConnectModal from './WalletConnectAppConnectModal'
import WalletConnectProposalModal from './WalletConnectProposalModal'
import WalletConnectSetupCard from './WalletConnectSetupCard'

export default function WalletConnectPage({ walletId }: WalletConnectPageProps): React.JSX.Element {
  const { status, sessions, pendingRequests, identities, loading, error, refresh } = useWalletConnect(walletId)
  const [uri, setUri] = useState('')
  const [pairing, setPairing] = useState(false)
  const [pairError, setPairError] = useState<string | null>(null)
  const [qrOpen, setQrOpen] = useState(false)
  const [configOpen, setConfigOpen] = useState(false)
  const [savingConfig, setSavingConfig] = useState(false)
  const [configError, setConfigError] = useState<string | null>(null)
  const [disconnectingTopic, setDisconnectingTopic] = useState<string | null>(null)
  const [activeProposal, setActiveProposal] = useState<WalletConnectProposalDto | null>(null)
  const [proposalBusy, setProposalBusy] = useState<'approve' | 'reject' | null>(null)
  const [proposalError, setProposalError] = useState<string | null>(null)
  const [activeRequest, setActiveRequest] = useState<WalletConnectPendingRequestDto | null>(null)

  const proposals = status?.pendingProposals ?? []
  const isReady = status?.enabled === true && status?.configured === true

  const statusPill = (() => {
    if (!status) return { tone: StatusPillTone.Inactive, label: WALLETCONNECT_COPY.statusDisabled }
    if (!status.configured) return { tone: StatusPillTone.Warning, label: WALLETCONNECT_COPY.statusUnconfigured }
    if (!status.enabled) return { tone: StatusPillTone.Inactive, label: WALLETCONNECT_COPY.statusDisabled }
    if (status.connected) return { tone: StatusPillTone.Success, label: WALLETCONNECT_COPY.statusConnected }
    return { tone: StatusPillTone.Accent, label: WALLETCONNECT_COPY.statusReady }
  })()

  const handleSaveConfig = async (enabled: boolean, projectId: string | null): Promise<void> => {
    setSavingConfig(true)
    setConfigError(null)
    try {
      const update = projectId === null && status?.hasProjectId
        ? { enabled }
        : { enabled, projectId }
      await API.setWalletConnectConfig(update)
      toast.success('WalletConnect settings saved')
      setConfigOpen(false)
      await refresh()
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Failed to save configuration')
    } finally {
      setSavingConfig(false)
    }
  }

  const submitPair = async (candidate: string): Promise<void> => {
    const trimmed = candidate.trim()
    if (!isPlausiblePairingUri(trimmed)) {
      setPairError(WALLETCONNECT_COPY.invalidUriError)
      return
    }
    setPairing(true)
    setPairError(null)
    try {
      const result = await API.pairWalletConnectUri(walletId, trimmed)
      setUri('')
      if (result.proposal) {
        setActiveProposal(result.proposal)
      } else {
        toast.success('Pairing request sent')
      }
      await refresh()
    } catch (err) {
      setPairError(err instanceof Error ? err.message : 'Failed to pair dApp')
    } finally {
      setPairing(false)
    }
  }

  const handleApproveProposal = async (selectedIdentityIds: string[]): Promise<void> => {
    if (!activeProposal) return
    setProposalBusy('approve')
    setProposalError(null)
    try {
      await API.approveWalletConnectProposal(walletId, activeProposal.handle, selectedIdentityIds)
      toast.success(`Connected ${activeProposal.proposer.metadata.name}`)
      setActiveProposal(null)
      await refresh()
    } catch (err) {
      setProposalError(err instanceof Error ? err.message : 'Failed to approve session')
    } finally {
      setProposalBusy(null)
    }
  }

  const handleRejectProposal = async (): Promise<void> => {
    if (!activeProposal) return
    setProposalBusy('reject')
    setProposalError(null)
    try {
      await API.rejectWalletConnectProposal(activeProposal.handle)
      toast.success('Proposal rejected')
      setActiveProposal(null)
      await refresh()
    } catch (err) {
      setProposalError(err instanceof Error ? err.message : 'Failed to reject proposal')
    } finally {
      setProposalBusy(null)
    }
  }

  const handleDisconnect = async (topic: string): Promise<void> => {
    setDisconnectingTopic(topic)
    try {
      await API.disconnectWalletConnectSession(walletId, topic)
      toast.success('Session disconnected')
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to disconnect session')
    } finally {
      setDisconnectingTopic(null)
    }
  }

  return (
    <div className={'relative flex flex-col pb-12'}>
      <div className={'px-12'}>
        <PageHeader
          title={PAGE_HEADERS.walletConnect.title}
          subtitle={PAGE_HEADERS.walletConnect.subtitle}
          actions={(
            <div className={'flex items-center gap-2'}>
              <StatusPill tone={statusPill.tone}>{statusPill.label}</StatusPill>
              <button
                type={'button'}
                onClick={() => {
                  setConfigError(null)
                  setConfigOpen(true)
                }}
                className={'inline-flex h-8 cursor-pointer items-center gap-2 rounded-xl bg-dash-brand/12 px-3 text-sm font-medium text-dash-brand transition-colors hover:bg-dash-brand/18 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
              >
                <SettingsIcon size={14} color={'currentColor'} />
                {WALLETCONNECT_COPY.configureButton}
              </button>
            </div>
          )}
        />

        {error && (
          <Alert
            tone={AlertTone.Error}
            icon={<ExclamationIcon size={16} color={'currentColor'} />}
            title={error}
            className={'mb-4'}
          />
        )}

        {status?.lastError && isReady && (
          <Alert
            tone={AlertTone.Warning}
            icon={<ExclamationIcon size={16} color={'currentColor'} />}
            title={status.lastError}
            className={'mb-4'}
          />
        )}

        {!loading && status && !isReady ? (
          <WalletConnectSetupCard
            enabled={status.enabled}
            hasProjectId={status.hasProjectId}
            projectIdSource={status.projectIdSource}
            projectIdPreview={status.projectIdPreview}
            saving={savingConfig}
            error={configError}
            onSave={handleSaveConfig}
          />
        ) : (
          <div className={`relative flex flex-col gap-5 rounded-3xl p-5 sm:p-6 ${SURFACE_PANEL}`}>
            <form
              onSubmit={e => {
                e.preventDefault()
                void submitPair(uri)
              }}
              className={'flex flex-col gap-2.5'}
            >
              <div className={'flex items-center justify-between gap-2'}>
                <Text reset size={14} weight={'extrabold'} color={'brand'}>
                  {WALLETCONNECT_COPY.pairTitle}
                </Text>
                {status?.activeNetwork && (
                  <CustomBadge variant={'accent'} text={status.activeNetwork} />
                )}
              </div>
              <div className={'flex flex-wrap items-center gap-2'}>
                <div className={`flex min-w-64 flex-1 items-center gap-2 ${FIELD_COMPACT}`}>
                  <input
                    type={'text'}
                    value={uri}
                    onChange={e => {
                      setUri(e.target.value)
                      if (pairError) setPairError(null)
                    }}
                    placeholder={WALLETCONNECT_COPY.uriPlaceholder}
                    spellCheck={false}
                    autoComplete={'off'}
                    className={'w-full min-w-0 bg-transparent font-mono text-xs dash-text-default outline-none placeholder:opacity-45'}
                  />
                </div>
                <Button
                  type={'button'}
                  colorScheme={'primary-light'}
                  size={'sm'}
                  onClick={() => setQrOpen(true)}
                  className={'h-10 gap-1.5 rounded-xl'}
                >
                  <QrCodeIcon size={14} color={'currentColor'} />
                  {WALLETCONNECT_COPY.scanButton}
                </Button>
                <Button
                  type={'submit'}
                  colorScheme={'primary'}
                  size={'sm'}
                  disabled={pairing || uri.trim().length === 0}
                  className={'h-10 rounded-xl px-5'}
                >
                  {pairing ? WALLETCONNECT_COPY.pairingButton : WALLETCONNECT_COPY.pairButton}
                </Button>
              </div>
              {pairError && (
                <Alert
                  tone={AlertTone.Warning}
                  icon={<ExclamationIcon size={16} color={'currentColor'} />}
                  title={pairError}
                />
              )}
            </form>

            {proposals.length > 0 && (
              <>
                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                <div className={'flex flex-col gap-3'}>
                  <Text reset size={14} weight={'extrabold'} color={'brand'}>
                    {WALLETCONNECT_COPY.proposalsTitle}
                  </Text>
                  <div className={'flex flex-col gap-2'}>
                    {proposals.map(proposal => {
                      const badge = verifyBadgeMeta(proposal.verifyStatus)
                      return (
                        <div key={proposal.handle} className={`${SURFACE_ROW} flex items-center gap-3.5`}>
                          <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 text-sm font-extrabold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
                            {peerInitial(proposal.proposer.metadata.name)}
                          </span>
                          <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                            <Text reset size={14} weight={'bold'} color={'brand'}>
                              {proposal.proposer.metadata.name}
                            </Text>
                            {proposal.proposer.metadata.url && (
                              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'break-all'}>
                                {proposal.proposer.metadata.url}
                              </Text>
                            )}
                          </div>
                          <CustomBadge variant={badge.variant} text={badge.label} />
                          <Button
                            type={'button'}
                            size={'compact'}
                            colorScheme={'primary'}
                            onClick={() => {
                              setProposalError(null)
                              setActiveProposal(proposal)
                            }}
                            className={'rounded-xl'}
                          >
                            {WALLETCONNECT_COPY.reviewButton}
                          </Button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </>
            )}

            {pendingRequests.length > 0 && (
              <>
                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                <div className={'flex flex-col gap-3'}>
                  <Text reset size={14} weight={'extrabold'} color={'brand'}>
                    {WALLETCONNECT_COPY.requestsTitle}
                  </Text>
                  <div className={'flex flex-col gap-2'}>
                    {pendingRequests.map(req => (
                      <div key={`${req.topic}:${req.id}`} className={`${SURFACE_ROW} flex items-center gap-3.5`}>
                        <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 text-sm font-extrabold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
                          {peerInitial(req.peer.name)}
                        </span>
                        <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                          <Text reset size={14} weight={'bold'} color={'brand'}>
                            {req.peer.name}
                          </Text>
                          <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                            {methodDisplayName(req.method)}
                          </Text>
                        </div>
                        <CustomBadge variant={'warning'} text={'Action needed'} />
                        <Button
                          type={'button'}
                          size={'compact'}
                          colorScheme={'primary'}
                          onClick={() => setActiveRequest(req)}
                          className={'rounded-xl'}
                        >
                          {WALLETCONNECT_COPY.reviewButton}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

            <div className={'flex flex-col gap-3'}>
              <div className={'flex items-center justify-between gap-2'}>
                <div className={'flex items-center gap-2'}>
                  <Text reset size={14} weight={'extrabold'} color={'brand'}>
                    {WALLETCONNECT_COPY.sessionsTitle}
                  </Text>
                  <span className={'min-w-7 rounded-full bg-dash-brand/12 px-2 py-0.5 text-center text-xs font-semibold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
                    {sessions.length}
                  </span>
                </div>
              </div>

              {sessions.length === 0 ? (
                <div className={`${SURFACE_ROW} flex flex-col items-center justify-center gap-2 py-10 text-center`}>
                  <span className={'flex size-10 items-center justify-center rounded-xl bg-dash-brand/10 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
                    <WalletConnectIcon size={20} color={'currentColor'} />
                  </span>
                  <Text reset size={14} weight={'extrabold'} color={'brand'}>
                    {WALLETCONNECT_COPY.noSessionsTitle}
                  </Text>
                  <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                    {WALLETCONNECT_COPY.noSessionsBody}
                  </Text>
                </div>
              ) : (
                <div className={'flex flex-col gap-2.5'}>
                  {sessions.map(session => (
                    <div key={session.topic} className={`${SURFACE_ROW} flex flex-col gap-3`}>
                      <div className={'flex items-center gap-3.5'}>
                        <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 text-sm font-extrabold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
                          {peerInitial(session.peerName)}
                        </span>
                        <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                          <Text reset size={14} weight={'extrabold'} color={'brand'}>
                            {session.peerName}
                          </Text>
                          {session.peerUrl && (
                            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'break-all'}>
                              {session.peerUrl}
                            </Text>
                          )}
                        </div>
                        <Button
                          type={'button'}
                          size={'compact'}
                          colorScheme={'primary-light'}
                          disabled={disconnectingTopic !== null}
                          onClick={() => void handleDisconnect(session.topic)}
                          className={'rounded-xl text-dash-error dark:text-red-400'}
                        >
                          {disconnectingTopic === session.topic
                            ? WALLETCONNECT_COPY.disconnectingButton
                            : WALLETCONNECT_COPY.disconnectButton}
                        </Button>
                      </div>

                      <div className={'flex flex-wrap gap-1.5'}>
                        {session.chains.map(chain => (
                          <CustomBadge key={chain} variant={'accent'} text={chainDisplayName(chain)} />
                        ))}
                        {session.methods.map(method => (
                          <CustomBadge key={method} variant={'default'} text={methodDisplayName(method)} />
                        ))}
                      </div>

                      <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

                      <div className={'flex flex-col gap-1.5 text-xs'}>
                        <div className={'flex flex-col gap-0.5'}>
                          <Text reset size={10} weight={'bold'} color={'brand'} opacity={50}>
                            {WALLETCONNECT_COPY.topicLabel}
                          </Text>
                          <HighlightedIdentifier className={'text-xs!'}>
                            {session.topic}
                          </HighlightedIdentifier>
                        </div>
                        <div className={'flex items-center justify-between gap-2'}>
                          <Text reset size={10} weight={'bold'} color={'brand'} opacity={50}>
                            {WALLETCONNECT_COPY.expiresLabel}
                          </Text>
                          <Text reset size={10} weight={'bold'} color={'brand'} opacity={70}>
                            {formatSessionExpiry(session.expiry)}
                          </Text>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <QrScanModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onResult={text => {
          setQrOpen(false)
          setUri(text)
          void submitPair(text)
        }}
      />

      {configOpen && status && (
        <Modal
          open={configOpen}
          onClose={() => setConfigOpen(false)}
          title={WALLETCONNECT_COPY.settingsTitle}
          size={ModalSize.Md}
        >
          <div className={'mt-3'}>
            <WalletConnectSetupCard
              enabled={status.enabled}
              hasProjectId={status.hasProjectId}
              projectIdSource={status.projectIdSource}
              projectIdPreview={status.projectIdPreview}
              saving={savingConfig}
              error={configError}
              onSave={handleSaveConfig}
            />
          </div>
        </Modal>
      )}

      {activeProposal && (
        <WalletConnectProposalModal
          open={activeProposal !== null}
          proposal={activeProposal}
          identities={identities}
          busy={proposalBusy}
          error={proposalError}
          onApprove={ids => void handleApproveProposal(ids)}
          onReject={() => void handleRejectProposal()}
          onClose={() => setActiveProposal(null)}
        />
      )}

      {activeRequest && (
        <WalletConnectAppConnectModal
          open={activeRequest !== null}
          walletId={walletId}
          request={activeRequest}
          identities={identities}
          onClose={() => setActiveRequest(null)}
          onCompleted={() => {
            setActiveRequest(null)
            void refresh()
          }}
        />
      )}
    </div>
  )
}
