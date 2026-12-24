import { useState } from 'react'
import { API } from '@renderer/api'
import type {
  SharedStandbyBroadcastResultDto,
  SharedStandbyCreateResultDto,
  SharedStandbyFileInspectionDto,
  StandbyDissolveVariant,
} from '@renderer/api/types'
import {
  Button,
  CheckIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import PasswordField from '@renderer/components/ui/PasswordField'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DASH_UNIT } from '@renderer/constants/balance'
import { SHARED_MAINTENANCE_COPY } from '@renderer/constants/masternodeEnhancements'
import { MASTERNODE_LIST_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTER_WIZARD_PANEL_CLASSES } from '@renderer/constants/masternodeRegistration'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { TRANSACTION_DETAIL_CARD_CLASS } from '@renderer/constants/transactionsPage'
import { AlertTone } from '@renderer/enums/AlertTone'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { SharedMaintenanceCardProps } from '@renderer/types/MasternodeEnhancements'
import { davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'

export default function SharedMaintenanceCard({
  walletId,
  node,
}: SharedMaintenanceCardProps): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<SharedStandbyCreateResultDto | null>(null)
  const [jsonInput, setJsonInput] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [inspection, setInspection] = useState<SharedStandbyFileInspectionDto | null>(null)
  const [variant, setVariant] = useState<StandbyDissolveVariant>('full')
  const [broadcasting, setBroadcasting] = useState(false)
  const [broadcasted, setBroadcasted] = useState<SharedStandbyBroadcastResultDto | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async (): Promise<void> => {
    if (password.length === 0 || creating) return
    setCreating(true)
    setError(null)
    try {
      const bundle = await API.createSharedStandbyDissolve(walletId, node.proTxHash, password)
      setCreated(bundle)
      setJsonInput(bundle.json)
      setPassword('')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  const handleDownload = async (): Promise<void> => {
    if (created == null) return
    try {
      await API.saveTextFile(created.fileName, created.json)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const handleVerify = async (): Promise<void> => {
    if (jsonInput.trim() === '' || verifying) return
    setVerifying(true)
    setError(null)
    setBroadcasted(null)
    try {
      const res = await API.inspectSharedStandbyFile(walletId, jsonInput.trim())
      setInspection(res)
      if (res.recommendedVariant != null) setVariant(res.recommendedVariant)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setVerifying(false)
    }
  }

  const handleBroadcast = async (): Promise<void> => {
    if (inspection?.valid !== true || broadcasting) return
    setBroadcasting(true)
    setError(null)
    try {
      const res = await API.broadcastSharedStandbyDissolve(walletId, jsonInput.trim(), variant)
      setBroadcasted(res)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBroadcasting(false)
    }
  }

  return (
    <section className={TRANSACTION_DETAIL_CARD_CLASS}>
      <div className={'flex items-center justify-between gap-3 px-1'}>
        <DashboardHeading>{SHARED_MAINTENANCE_COPY.title}</DashboardHeading>
      </div>

      <div className={`flex flex-col gap-3 ${SURFACE_ROW}`}>
        <div className={'flex flex-col gap-0.5'}>
          <Text size={14} weight={'extrabold'} color={'brand'}>
            {SHARED_MAINTENANCE_COPY.standbyTitle}
          </Text>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {SHARED_MAINTENANCE_COPY.standbyDescription}
          </Text>
        </div>

        <div className={'flex flex-wrap items-center gap-2'}>
          <div className={'min-w-[12rem] flex-1'}>
            <PasswordField
              id={`shared-maintenance-password-${node.proTxHash}`}
              label={SHARED_MAINTENANCE_COPY.passwordLabel}
              hideLabel
              value={password}
              onChange={(value) => { setPassword(value); setError(null) }}
              onSubmit={() => { void handleCreate() }}
              disabled={creating}
              autoFocus={false}
            />
          </div>
          <Button
            type={'button'}
            size={'compact'}
            colorScheme={'primary-light'}
            disabled={password.length === 0 || creating}
            onClick={() => { void handleCreate() }}
            className={'rounded-[.75rem]'}
          >
            {creating ? SHARED_MAINTENANCE_COPY.creatingLabel : SHARED_MAINTENANCE_COPY.createButton}
          </Button>
          {created != null && (
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'lightBlue-mint'}
              onClick={() => { void handleDownload() }}
              className={'rounded-[.75rem]'}
            >
              {SHARED_MAINTENANCE_COPY.downloadButton}
            </Button>
          )}
        </div>

        {created != null && (
          <Alert
            tone={AlertTone.Success}
            icon={<CheckIcon size={14} color={'currentColor'} />}
            title={SHARED_MAINTENANCE_COPY.savedLabel}
            description={created.fileName}
          />
        )}

        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />

        <div className={'flex flex-col gap-2'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {SHARED_MAINTENANCE_COPY.inspectLabel}
          </Text>
          <textarea
            value={jsonInput}
            onChange={(event) => { setJsonInput(event.target.value); setInspection(null); setBroadcasted(null) }}
            placeholder={SHARED_MAINTENANCE_COPY.jsonPlaceholder}
            rows={4}
            className={`w-full resize-y font-mono text-xs! placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40 ${REGISTER_WIZARD_PANEL_CLASSES.fieldBox}`}
          />
          <div className={'flex flex-wrap items-center gap-2'}>
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'primary-light'}
              disabled={jsonInput.trim() === '' || verifying}
              onClick={() => { void handleVerify() }}
              className={'rounded-[.75rem]'}
            >
              {verifying ? SHARED_MAINTENANCE_COPY.verifyingLabel : SHARED_MAINTENANCE_COPY.verifyButton}
            </Button>
          </div>
        </div>

        {inspection != null && (
          <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
            <div className={'flex items-center justify-between gap-2'}>
              <StatusPill tone={inspection.valid ? StatusPillTone.Success : StatusPillTone.Danger}>
                {inspection.valid ? SHARED_MAINTENANCE_COPY.validBadge : SHARED_MAINTENANCE_COPY.invalidBadge}
              </StatusPill>
              {inspection.shareIndex != null && inspection.shareCount != null && (
                <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                  {`${SHARED_MAINTENANCE_COPY.shareLabel} ${inspection.shareIndex + 1} / ${inspection.shareCount}`}
                </Text>
              )}
            </div>
            {inspection.error != null ? (
              <Text size={12} weight={'medium'} color={'red'}>
                {inspection.error}
              </Text>
            ) : (
              <>
                <div className={'grid grid-cols-1 gap-2 sm:grid-cols-3'}>
                  <div>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
                      {SHARED_MAINTENANCE_COPY.penaltyLabel}
                    </Text>
                    <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                      {inspection.earlyPenaltyDuffs != null ? `${davToDash(inspection.earlyPenaltyDuffs)} ${DASH_UNIT}` : '—'}
                    </Text>
                  </div>
                  <div>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
                      {SHARED_MAINTENANCE_COPY.feeLabel}
                    </Text>
                    <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                      {inspection.feeDuffs != null ? `${davToDash(inspection.feeDuffs)} ${DASH_UNIT}` : '—'}
                    </Text>
                  </div>
                  <div>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
                      {SHARED_MAINTENANCE_COPY.validFromLabel}
                    </Text>
                    <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                      {inspection.fullValidFrom != null ? `#${inspection.fullValidFrom.toLocaleString('en-US')}` : '—'}
                    </Text>
                  </div>
                </div>
                {inspection.fullTxid != null && (
                  <div className={'flex min-w-0 items-center gap-1.5'}>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                      {SHARED_MAINTENANCE_COPY.fullTxLabel}
                    </Text>
                    <HighlightedIdentifier className={'min-w-0 text-[0.6875rem]! break-all'}>
                      {inspection.fullTxid}
                    </HighlightedIdentifier>
                    <CopyButton text={inspection.fullTxid} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
                  </div>
                )}
                {inspection.immediateTxid != null && (
                  <div className={'flex min-w-0 items-center gap-1.5'}>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                      {SHARED_MAINTENANCE_COPY.immediateTxLabel}
                    </Text>
                    <HighlightedIdentifier className={'min-w-0 text-[0.6875rem]! break-all'}>
                      {inspection.immediateTxid}
                    </HighlightedIdentifier>
                    <CopyButton text={inspection.immediateTxid} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
                  </div>
                )}

                <div className={'flex flex-wrap items-center justify-between gap-2 pt-1'}>
                  {inspection.hasImmediate && (
                    <div className={REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedWrap}>
                      <button
                        type={'button'}
                        onClick={() => setVariant('full')}
                        className={variant === 'full'
                          ? REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedActive
                          : REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedInactive}
                      >
                        {SHARED_MAINTENANCE_COPY.variantFull}
                      </button>
                      <button
                        type={'button'}
                        onClick={() => setVariant('immediate')}
                        className={variant === 'immediate'
                          ? REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedActive
                          : REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedInactive}
                      >
                        {SHARED_MAINTENANCE_COPY.variantImmediate}
                      </button>
                    </div>
                  )}
                  <Button
                    type={'button'}
                    size={'compact'}
                    colorScheme={'danger-light'}
                    disabled={broadcasting}
                    onClick={() => { void handleBroadcast() }}
                    className={'rounded-[.75rem]'}
                  >
                    {broadcasting ? SHARED_MAINTENANCE_COPY.broadcastingLabel : SHARED_MAINTENANCE_COPY.broadcastButton}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {broadcasted != null && (
          <Alert
            tone={AlertTone.Success}
            icon={<CheckIcon size={14} color={'currentColor'} />}
            title={SHARED_MAINTENANCE_COPY.broadcastDone}
            description={broadcasted.txid}
          />
        )}

        {error != null && (
          <Alert tone={AlertTone.Error} icon={<InfoCircleIcon size={14} />} title={'Maintenance error'} description={error} />
        )}
      </div>

      <div className={`flex flex-col gap-1 ${SURFACE_SECTION}`}>
        <Text size={12} weight={'extrabold'} color={'brand'}>
          {SHARED_MAINTENANCE_COPY.collabTitle}
        </Text>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
          {SHARED_MAINTENANCE_COPY.collabDescription}
        </Text>
      </div>
    </section>
  )
}
