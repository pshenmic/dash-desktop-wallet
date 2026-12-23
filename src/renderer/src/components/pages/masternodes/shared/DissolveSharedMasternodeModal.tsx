import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  Button,
  HighlightedIdentifier,
  InfoCircleIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import SignedActionModal from '@renderer/components/modal/SignedActionModal'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import CopyableError from '@renderer/components/ui/CopyableError'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import HashField from '@renderer/components/ui/HashField'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import ShareBar from '@renderer/components/ui/ShareBar'
import Spinner from '@renderer/components/ui/Spinner'
import { DASH_UNIT } from '@renderer/constants/balance'
import { NODE_SHARES_COPY, REGISTER_MASTERNODE_COPY } from '@renderer/constants/masternodeNodes'
import {
  DISSOLVE_SHARED_COPY,
  SHARED_DISSOLVE_MODE_OPTIONS,
} from '@renderer/constants/sharedDissolve'
import { CHIP_ACTION, FIELD_COMPACT, SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { SharedDissolveMode } from '@renderer/enums/Masternodes'
import { ModalSize } from '@renderer/enums/ModalSize'
import { SegmentedControlAppearance } from '@renderer/enums/SegmentedControlAppearance'
import { refreshMasternodes } from '@renderer/hooks/useMasternodes'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type {
  DecodedSharedDissolveTx,
  DissolveSharedMasternodeModalProps,
  SharedDissolveActionResult,
  SharedDissolvePreviewDto,
} from '@renderer/types/SharedDissolve'
import { davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'
import { transactionUrl } from '@renderer/utils/explorer'
import {
  calculateShareSummary,
  formatSharePercent,
  shareOriginBadge,
  shareRatio,
} from '@renderer/utils/masternodeNodes'
import {
  decodeSharedDissolveTransaction,
  formatDissolveSignaturesForCopy,
  signableShareActors,
  validateDecodedDissolveTx,
} from '@renderer/utils/sharedDissolve'
import {
  dissolveSharedMasternode,
  hasCooperativeDissolveBackend,
  hasUnilateralDissolveBackend,
  previewSharedMasternodeDissolve,
  signSharedMasternodeDissolve,
} from '@renderer/utils/sharedDissolveApi'
import { normalizeSharedTxHex } from '@renderer/utils/sharedRegistration'

export default function DissolveSharedMasternodeModal({
  walletId,
  node,
  walletAddresses,
  open,
  onClose,
}: DissolveSharedMasternodeModalProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? null
  const hexInputId = useId()
  const actors = useMemo(() => signableShareActors(node, walletAddresses), [node, walletAddresses])
  const shareSummary = useMemo(() => calculateShareSummary(node.shares, walletAddresses), [node.shares, walletAddresses])
  const [mode, setMode] = useState<SharedDissolveMode>(SharedDissolveMode.Unilateral)
  const [selectedActorIndex, setSelectedActorIndex] = useState<number>(actors[0]?.actorIndex ?? 0)
  const [txHex, setTxHex] = useState('')
  const [preview, setPreview] = useState<SharedDissolvePreviewDto | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewNonce, setPreviewNonce] = useState(0)
  const [copiedAll, setCopiedAll] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const unilateralReady = open && hasUnilateralDissolveBackend()
  const cooperativeReady = open && hasCooperativeDissolveBackend()

  useEffect(() => () => {
    if (copyTimerRef.current != null) clearTimeout(copyTimerRef.current)
  }, [])

  useEffect(() => {
    if (!open) return
    setMode(SharedDissolveMode.Unilateral)
    setSelectedActorIndex(actors[0]?.actorIndex ?? 0)
    setTxHex('')
    setPreview(null)
    setPreviewError(null)
    setCopiedAll(false)
  }, [open, node.proTxHash, actors])

  const activeActor = actors.find(actor => actor.actorIndex === selectedActorIndex) ?? actors[0] ?? null

  useEffect(() => {
    if (!open || mode !== SharedDissolveMode.Unilateral || activeActor == null || !unilateralReady) {
      setPreview(null)
      setPreviewLoading(false)
      setPreviewError(null)
      return
    }
    let cancelled = false
    setPreviewLoading(true)
    setPreviewError(null)
    void previewSharedMasternodeDissolve(walletId, node.proTxHash, activeActor.actorIndex)
      .then((res) => {
        if (!cancelled) setPreview(res)
      })
      .catch((err) => {
        if (!cancelled) {
          setPreview(null)
          setPreviewError(getErrorMessage(err))
        }
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, mode, walletId, node.proTxHash, activeActor, unilateralReady, previewNonce])

  const decodedState = useMemo<{
    decoded: DecodedSharedDissolveTx | null
    error: string | null
  }>(() => {
    const normalized = normalizeSharedTxHex(txHex)
    if (normalized === '') return { decoded: null, error: null }
    try {
      const decoded = decodeSharedDissolveTransaction(normalized, network, node)
      const validationError = validateDecodedDissolveTx(decoded, node)
      return { decoded, error: validationError }
    } catch (err) {
      return { decoded: null, error: getErrorMessage(err) }
    }
  }, [txHex, network, node])

  const isUnilateral = mode === SharedDissolveMode.Unilateral
  const canContinue = isUnilateral
    ? activeActor != null && (!unilateralReady || (!previewLoading && previewError == null && preview != null))
    : decodedState.decoded != null && decodedState.error == null

  const confirmBlocked = isUnilateral
    ? !unilateralReady || activeActor == null || previewLoading || previewError != null || preview == null
    : !cooperativeReady || decodedState.decoded == null || decodedState.error != null

  const copyAll = (text: string): void => {
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedAll(true)
    if (copyTimerRef.current != null) clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => setCopiedAll(false), 1800)
  }

  const run = async (password: string): Promise<SharedDissolveActionResult> => {
    if (isUnilateral) {
      const result = await dissolveSharedMasternode(
        walletId,
        node.proTxHash,
        activeActor!.actorIndex,
        password,
      )
      void refreshMasternodes(walletId)
      void refreshBalance(walletId)
      return { mode: SharedDissolveMode.Unilateral, result }
    }
    const result = await signSharedMasternodeDissolve(
      walletId,
      normalizeSharedTxHex(txHex),
      password,
    )
    return { mode: SharedDissolveMode.Cooperative, result }
  }

  const earlyPenaltyText = (data: SharedDissolvePreviewDto): string => {
    if (data.earlyPenaltyDuffs <= 0n || data.blocksRemainingInEarlyPeriod <= 0) {
      return DISSOLVE_SHARED_COPY.noEarlyPenalty
    }
    return DISSOLVE_SHARED_COPY.earlyPenaltyActiveTemplate
      .replace('{penalty}', `${davToDash(data.earlyPenaltyDuffs)} ${DASH_UNIT}`)
      .replace('{blocks}', String(data.blocksRemainingInEarlyPeriod))
      .replace('{period}', String(data.earlyPeriodBlocks))
  }

  const editContent = (
    <div className={'mt-4 flex flex-col gap-3'}>
      <Alert
        tone={AlertTone.Warning}
        icon={<InfoCircleIcon size={14} color={'currentColor'} />}
        title={DISSOLVE_SHARED_COPY.warningTitle}
        description={DISSOLVE_SHARED_COPY.warningDescription}
      />

      <div className={'flex flex-col gap-1.5'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
          {DISSOLVE_SHARED_COPY.modeLabel}
        </Text>
        <SegmentedControl
          options={SHARED_DISSOLVE_MODE_OPTIONS}
          value={mode}
          onChange={setMode}
          ariaLabel={DISSOLVE_SHARED_COPY.modeLabel}
          appearance={SegmentedControlAppearance.Boxed}
        />
      </div>

      {isUnilateral ? (
        <div className={'flex flex-col gap-3'}>
          {!unilateralReady && (
            <Alert
              tone={AlertTone.Info}
              icon={<InfoCircleIcon size={14} color={'currentColor'} />}
              title={DISSOLVE_SHARED_COPY.backendPendingTitle}
              description={DISSOLVE_SHARED_COPY.unilateralBackendPendingDescription}
            />
          )}

          <div className={'flex flex-col gap-1.5'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {DISSOLVE_SHARED_COPY.actorShareLabel}
            </Text>
            <div className={'flex flex-col gap-1.5'}>
              {actors.map((actor) => {
                const selected = actor.actorIndex === activeActor?.actorIndex
                return (
                  <button
                    key={`${actor.actorIndex}:${actor.ownerAddress}`}
                    type={'button'}
                    aria-pressed={selected}
                    onClick={() => setSelectedActorIndex(actor.actorIndex)}
                    className={`flex w-full cursor-pointer flex-col gap-1.5 text-left transition-colors ${SURFACE_ROW} ${
                      selected
                        ? 'border-dash-brand/45! bg-dash-brand/6! dark:border-dash-mint/45! dark:bg-dash-mint/8!'
                        : ''
                    }`}
                  >
                    <div className={'flex min-w-0 flex-wrap items-center justify-between gap-2'}>
                      <div className={'flex min-w-0 items-center gap-2'}>
                        <Text size={12} weight={'extrabold'} color={'brand'} className={'shrink-0 tabular-nums'}>
                          {`${DISSOLVE_SHARED_COPY.shareIndexPrefix}${actor.actorIndex + 1}`}
                        </Text>
                        <CustomBadge
                          variant={actor.origin === 'wallet' ? 'accent' : 'muted'}
                          size={'xs'}
                          text={actor.origin === 'wallet'
                            ? DISSOLVE_SHARED_COPY.walletOriginBadge
                            : DISSOLVE_SHARED_COPY.importedOriginBadge}
                          className={'shrink-0'}
                        />
                      </div>
                      <Text size={12} weight={'extrabold'} color={'brand'} className={'shrink-0 tabular-nums'}>
                        {`${davToDash(actor.amountDuffs)} ${DASH_UNIT} (${formatSharePercent(actor.ratio)})`}
                      </Text>
                    </div>
                    <HighlightedIdentifier className={'min-w-0 text-xs! break-all'}>
                      {actor.ownerAddress}
                    </HighlightedIdentifier>
                  </button>
                )
              })}
            </div>
          </div>

          {unilateralReady && previewLoading && (
            <div className={`flex items-center gap-2.5 ${SURFACE_SECTION}`}>
              <Spinner size={16} />
              <Text size={12} weight={'medium'} color={'brand'} opacity={70}>
                {DISSOLVE_SHARED_COPY.previewLoading}
              </Text>
            </div>
          )}

          {unilateralReady && !previewLoading && previewError != null && (
            <div className={'flex flex-col gap-2'}>
              <CopyableError message={`${DISSOLVE_SHARED_COPY.previewErrorTitle}: ${previewError}`} />
              <div>
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'primary-light'}
                  onClick={() => setPreviewNonce(n => n + 1)}
                >
                  {DISSOLVE_SHARED_COPY.retryPreview}
                </Button>
              </div>
            </div>
          )}

          {unilateralReady && !previewLoading && preview != null && (
            <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
              <div className={'flex flex-col gap-1'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {DISSOLVE_SHARED_COPY.dissolveSignHashLabel}
                </Text>
                <div className={'flex items-center gap-2'}>
                  <HighlightedIdentifier className={'min-w-0 flex-1 text-xs! break-all'}>
                    {preview.dissolveSignHash}
                  </HighlightedIdentifier>
                  <CopyButton text={preview.dissolveSignHash} className={'shrink-0'} />
                </div>
              </div>
              <div className={'flex flex-wrap items-center justify-between gap-3'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {DISSOLVE_SHARED_COPY.earlyExitStatusLabel}
                </Text>
                <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums text-right'}>
                  {earlyPenaltyText(preview)}
                </Text>
              </div>
              <div className={'flex flex-wrap items-center justify-between gap-3'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {DISSOLVE_SHARED_COPY.networkFeeLabel}
                </Text>
                <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums text-right'}>
                  {`${davToDash(preview.feeDuffs)} ${DASH_UNIT}`}
                </Text>
              </div>
              {preview.outputs.length > 0 && (
                <div className={'flex flex-col gap-1.5 pt-1'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                    {DISSOLVE_SHARED_COPY.refundOutputsLabel}
                  </Text>
                  {preview.outputs.map((output, index) => (
                    <div key={`${output.address ?? 'script'}:${index}`} className={`flex flex-col gap-1 ${SURFACE_ROW}`}>
                      <div className={'flex items-center justify-between gap-3'}>
                        <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                          {output.shareIndex != null
                            ? `${DISSOLVE_SHARED_COPY.shareIndexPrefix}${output.shareIndex + 1}`
                            : DISSOLVE_SHARED_COPY.outputAddressFallback}
                        </Text>
                        <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                          {`${davToDash(output.amountDuffs)} ${DASH_UNIT}`}
                        </Text>
                      </div>
                      {output.address != null && (
                        <HighlightedIdentifier className={'min-w-0 text-xs! break-all'}>
                          {output.address}
                        </HighlightedIdentifier>
                      )}
                      {output.penaltyDeltaDuffs > 0n && (
                        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                          {`${DISSOLVE_SHARED_COPY.penaltyDeltaPrefix}-${davToDash(output.penaltyDeltaDuffs)} ${DASH_UNIT}`}
                        </Text>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!unilateralReady && node.shares != null && node.shares.length > 0 && shareSummary != null && (
            <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
              <div className={'flex flex-wrap items-center justify-between gap-2'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {DISSOLVE_SHARED_COPY.sharesSection}
                </Text>
                <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'tabular-nums'}>
                  {`${NODE_SHARES_COPY.totalCollateral}: ${davToDash(shareSummary.totalDuffs)} ${DASH_UNIT}`}
                </Text>
              </div>
              {node.shares.map((share, index) => {
                const ratio = shareRatio(share.amountDuffs, shareSummary.totalDuffs)
                return (
                  <div key={`${share.ownerAddress}:${index}`} className={`flex flex-col gap-1.5 ${SURFACE_ROW}`}>
                    <div className={'flex flex-wrap items-center justify-between gap-2'}>
                      <div className={'flex items-center gap-2'}>
                        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                          {`#${index + 1}`}
                        </Text>
                        <CustomBadge {...shareOriginBadge(share, walletAddresses)} className={'shrink-0'} />
                      </div>
                      <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                        {`${davToDash(share.amountDuffs)} ${DASH_UNIT} (${formatSharePercent(ratio)})`}
                      </Text>
                    </div>
                    <HighlightedIdentifier className={'min-w-0 text-xs! break-all'}>
                      {share.ownerAddress}
                    </HighlightedIdentifier>
                    <ShareBar share={ratio} />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <div className={'flex flex-col gap-3'}>
          {!cooperativeReady && (
            <Alert
              tone={AlertTone.Info}
              icon={<InfoCircleIcon size={14} color={'currentColor'} />}
              title={DISSOLVE_SHARED_COPY.backendPendingTitle}
              description={DISSOLVE_SHARED_COPY.cooperativeBackendPendingDescription}
            />
          )}

          <div className={'flex flex-col gap-1.5'}>
            <label htmlFor={hexInputId}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {DISSOLVE_SHARED_COPY.txHexLabel}
              </Text>
            </label>
            <div className={`${FIELD_COMPACT} py-2.5 ${decodedState.error != null ? 'border-dash-orange!' : ''}`}>
              <textarea
                id={hexInputId}
                rows={4}
                value={txHex}
                onChange={event => setTxHex(event.target.value)}
                placeholder={DISSOLVE_SHARED_COPY.txHexPlaceholder}
                autoComplete={'off'}
                autoCorrect={'off'}
                autoCapitalize={'off'}
                spellCheck={false}
                className={'min-h-[5.5rem] w-full resize-y bg-transparent p-0 font-mono text-xs leading-relaxed break-all outline-none dash-text-default placeholder:font-sans placeholder:text-sm placeholder:text-current placeholder:opacity-40'}
              />
            </div>
          </div>

          {decodedState.error != null && (
            <CopyableError message={decodedState.error} />
          )}

          {decodedState.decoded != null && (
            <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
              <div className={'flex flex-wrap items-center justify-between gap-2'}>
                <Text size={12} weight={'extrabold'} color={'brand'}>
                  {DISSOLVE_SHARED_COPY.decodedSummaryLabel}
                </Text>
                <CustomBadge
                  variant={decodedState.decoded.spendsNodeCollateral === true ? 'accent' : 'muted'}
                  size={'xs'}
                  text={decodedState.decoded.spendsNodeCollateral === true
                    ? DISSOLVE_SHARED_COPY.collateralMatchVerified
                    : DISSOLVE_SHARED_COPY.collateralMatchUnverified}
                />
              </div>

              <div className={'flex flex-wrap items-center justify-between gap-3'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {DISSOLVE_SHARED_COPY.payloadVersionLabel}
                </Text>
                <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                  {`v${decodedState.decoded.version}`}
                </Text>
              </div>
              <div className={'flex flex-wrap items-center justify-between gap-3'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {DISSOLVE_SHARED_COPY.inferredModeLabel}
                </Text>
                <Text size={12} weight={'extrabold'} color={'brand'}>
                  {decodedState.decoded.inferredMode === SharedDissolveMode.Unilateral
                    ? DISSOLVE_SHARED_COPY.unilateralModeValue
                    : DISSOLVE_SHARED_COPY.cooperativeModeValue}
                </Text>
              </div>
              <div className={'flex flex-wrap items-center justify-between gap-3'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {DISSOLVE_SHARED_COPY.signaturesProgressLabel}
                </Text>
                <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                  {`${decodedState.decoded.signedSigCount} / ${decodedState.decoded.sigCount}`}
                </Text>
              </div>
              <div className={'flex flex-wrap items-center justify-between gap-3'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {DISSOLVE_SHARED_COPY.shareLabel}
                </Text>
                <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                  {`${DISSOLVE_SHARED_COPY.shareIndexPrefix}${decodedState.decoded.actorIndex + 1}`}
                </Text>
              </div>

              <div className={'flex flex-col gap-1'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {DISSOLVE_SHARED_COPY.dissolveSignHashLabel}
                </Text>
                <div className={'flex items-center gap-2'}>
                  <HighlightedIdentifier className={'min-w-0 flex-1 text-xs! break-all'}>
                    {decodedState.decoded.dissolveSignHash}
                  </HighlightedIdentifier>
                  <CopyButton text={decodedState.decoded.dissolveSignHash} className={'shrink-0'} />
                </div>
              </div>

              <div className={'flex flex-col gap-1.5 pt-1'}>
                <div className={'flex flex-wrap items-center justify-between gap-2'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                    {DISSOLVE_SHARED_COPY.refundOutputsLabel}
                  </Text>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'tabular-nums'}>
                    {`${DISSOLVE_SHARED_COPY.totalRefundLabel}: ${davToDash(decodedState.decoded.totalOutputDuffs)} ${DASH_UNIT}`}
                  </Text>
                </div>
                {decodedState.decoded.outputs.map(output => (
                  <div key={`${output.index}:${output.scriptHex}`} className={`flex flex-col gap-1 ${SURFACE_ROW}`}>
                    <div className={'flex items-center justify-between gap-3'}>
                      <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                        {`#${output.index + 1} · ${output.scriptLabel}`}
                      </Text>
                      <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                        {`${davToDash(output.amountDuffs)} ${DASH_UNIT}`}
                      </Text>
                    </div>
                    <HighlightedIdentifier className={'min-w-0 text-xs! break-all'}>
                      {output.address ?? output.scriptHex}
                    </HighlightedIdentifier>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )

  const summarySignHash = isUnilateral
    ? preview?.dissolveSignHash ?? null
    : decodedState.decoded?.dissolveSignHash ?? null

  const summaryContent = (
    <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
      <div className={'flex flex-col gap-1'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
          {REGISTER_MASTERNODE_COPY.proTxHashLabel}
        </Text>
        <HighlightedIdentifier className={'min-w-0 text-xs! break-all'}>
          {node.proTxHash}
        </HighlightedIdentifier>
      </div>
      <div className={'flex items-center justify-between gap-4'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
          {DISSOLVE_SHARED_COPY.modeSummaryLabel}
        </Text>
        <Text size={12} weight={'extrabold'} color={'brand'} className={'text-right'}>
          {isUnilateral
            ? DISSOLVE_SHARED_COPY.unilateralModeValue
            : DISSOLVE_SHARED_COPY.cooperativeModeValue}
        </Text>
      </div>
      {isUnilateral && activeActor != null && (
        <div className={'flex flex-col gap-1'}>
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {DISSOLVE_SHARED_COPY.shareLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums text-right'}>
              {`${DISSOLVE_SHARED_COPY.shareIndexPrefix}${activeActor.actorIndex + 1} · ${davToDash(activeActor.amountDuffs)} ${DASH_UNIT}`}
            </Text>
          </div>
          <HighlightedIdentifier className={'min-w-0 text-xs! break-all'}>
            {activeActor.ownerAddress}
          </HighlightedIdentifier>
        </div>
      )}
      {!isUnilateral && decodedState.decoded != null && (
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
            {DISSOLVE_SHARED_COPY.signaturesProgressLabel}
          </Text>
          <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums text-right'}>
            {`${decodedState.decoded.signedSigCount} / ${decodedState.decoded.sigCount}`}
          </Text>
        </div>
      )}
      {isUnilateral && preview != null && (
        <>
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {DISSOLVE_SHARED_COPY.earlyExitStatusLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums text-right'}>
              {earlyPenaltyText(preview)}
            </Text>
          </div>
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {DISSOLVE_SHARED_COPY.networkFeeLabel}
            </Text>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums text-right'}>
              {`${davToDash(preview.feeDuffs)} ${DASH_UNIT}`}
            </Text>
          </div>
        </>
      )}
      {summarySignHash != null && (
        <div className={'flex flex-col gap-1'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {DISSOLVE_SHARED_COPY.dissolveSignHashLabel}
          </Text>
          <HighlightedIdentifier className={'min-w-0 text-xs! break-all'}>
            {summarySignHash}
          </HighlightedIdentifier>
        </div>
      )}
    </div>
  )

  const shortfallNotice = (isUnilateral && !unilateralReady) || (!isUnilateral && !cooperativeReady) ? (
    <Alert
      tone={AlertTone.Info}
      icon={<InfoCircleIcon size={14} color={'currentColor'} />}
      title={DISSOLVE_SHARED_COPY.backendPendingTitle}
      description={isUnilateral
        ? DISSOLVE_SHARED_COPY.unilateralBackendPendingDescription
        : DISSOLVE_SHARED_COPY.cooperativeBackendPendingDescription}
    />
  ) : undefined

  return (
    <SignedActionModal<SharedDissolveActionResult>
      open={open}
      onClose={onClose}
      title={DISSOLVE_SHARED_COPY.title}
      description={DISSOLVE_SHARED_COPY.description}
      size={ModalSize.Lg}
      edit={{
        content: editContent,
        continueLabel: isUnilateral
          ? DISSOLVE_SHARED_COPY.reviewUnilateral
          : DISSOLVE_SHARED_COPY.reviewCooperative,
        canContinue,
      }}
      summary={summaryContent}
      shortfall={shortfallNotice}
      confirmLabel={isUnilateral
        ? DISSOLVE_SHARED_COPY.confirmUnilateral
        : DISSOLVE_SHARED_COPY.confirmCooperative}
      confirmDisabled={confirmBlocked}
      inlineErrors
      pendingLabel={isUnilateral
        ? DISSOLVE_SHARED_COPY.pendingUnilateral
        : DISSOLVE_SHARED_COPY.pendingCooperative}
      run={run}
      renderDone={(outcome) => {
        if (outcome.mode === SharedDissolveMode.Unilateral) {
          const { result } = outcome
          return {
            headline: DISSOLVE_SHARED_COPY.doneUnilateralHeadline,
            details: [
              { label: REGISTER_MASTERNODE_COPY.networkFee, value: `${davToDash(result.fee)} ${DASH_UNIT}` },
              { label: REGISTER_MASTERNODE_COPY.peersAcked, value: String(result.peersAcked) },
            ],
            hash: {
              value: result.txid,
              label: DISSOLVE_SHARED_COPY.txidLabel,
              explorerUrl: network == null ? null : transactionUrl(result.txid, network),
            },
          }
        }
        const { result } = outcome
        const formatted = formatDissolveSignaturesForCopy(result.signatures)
        return {
          headline: DISSOLVE_SHARED_COPY.doneCooperativeHeadline,
          note: DISSOLVE_SHARED_COPY.doneCooperativeNote,
          hash: {
            value: result.dissolveSignHash,
            label: DISSOLVE_SHARED_COPY.dissolveSignHashLabel,
            explorerUrl: null,
          },
          body: (
            <div className={'mt-4 flex flex-col gap-3'}>
              <div className={'flex flex-col gap-1.5'}>
                <div className={'flex items-center justify-between gap-2'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                    {DISSOLVE_SHARED_COPY.signaturesProgressLabel}
                  </Text>
                  <button
                    type={'button'}
                    onClick={() => copyAll(formatted)}
                    className={CHIP_ACTION}
                  >
                    {copiedAll
                      ? DISSOLVE_SHARED_COPY.copiedAllSignatures
                      : DISSOLVE_SHARED_COPY.copyAllSignatures}
                  </button>
                </div>
                {result.signatures.map(entry => (
                  <div key={entry.shareIndex} className={`flex flex-col gap-1 ${SURFACE_ROW}`}>
                    <div className={'flex items-center justify-between gap-2'}>
                      <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                        {`${DISSOLVE_SHARED_COPY.shareSignatureLabelPrefix}${entry.shareIndex + 1}`}
                      </Text>
                      <CopyButton text={entry.signature} className={'shrink-0'} />
                    </div>
                    <HighlightedIdentifier className={'min-w-0 font-mono text-xs! break-all'}>
                      {entry.signature}
                    </HighlightedIdentifier>
                  </div>
                ))}
              </div>
              {result.updatedTxHex != null && result.updatedTxHex !== '' && (
                <HashField
                  hash={result.updatedTxHex}
                  label={DISSOLVE_SHARED_COPY.updatedHexLabel}
                />
              )}
            </div>
          ),
        }
      }}
    />
  )
}
