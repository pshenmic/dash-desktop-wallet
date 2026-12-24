import { useMemo, useState } from 'react'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import { InfoCircleIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import Checkbox from '@renderer/components/ui/Checkbox'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import { toast } from '@renderer/components/ui/Toast'
import { API } from '@renderer/api'
import type { Network, PlatformTransaction, TransactionNoteDto } from '@renderer/api/types'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import {
  EXPORT_DATE_RANGE_OPTIONS,
  EXPORT_FORMAT_OPTIONS,
  type ExportDateRange,
  type ExportFormat,
} from '@renderer/constants/transactionNotes'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { SegmentedControlAppearance } from '@renderer/enums/SegmentedControlAppearance'
import { useFiat } from '@renderer/hooks/useFiat'
import { useRates } from '@renderer/hooks/useRates'
import type { WalletHistoryItem } from '@renderer/types/WalletTransaction'
import { getErrorMessage } from '@renderer/utils/error'
import {
  buildExportFileName,
  filterHistoryForExport,
  standardTransactionsToCsv,
  summarizeExportRows,
  taxTransactionsToCsv,
} from '@renderer/utils/taxCsv'

interface ExportTransactionsModalProps {
  open: boolean
  onClose: () => void
  network: Network | null
  transactions: readonly WalletHistoryItem[]
  platform: readonly PlatformTransaction[]
  notes: ReadonlyMap<string, TransactionNoteDto>
}

export default function ExportTransactionsModal({
  open,
  onClose,
  network,
  transactions,
  platform,
  notes,
}: ExportTransactionsModalProps): React.JSX.Element {
  const { currency } = useFiat()
  const ratesResult = useRates()
  const fiatRate = ratesResult.rates[currency] ?? null

  const [format, setFormat] = useState<ExportFormat>('standard')
  const [dateRange, setDateRange] = useState<ExportDateRange>('all')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [includePlatform, setIncludePlatform] = useState(true)
  const [includeShielded, setIncludeShielded] = useState(true)
  const [exporting, setExporting] = useState(false)

  const platformByHash = useMemo(
    () => new Map(platform.map((tx) => [tx.hash.toLowerCase(), tx])),
    [platform],
  )

  const filtered = useMemo(
    () => filterHistoryForExport(transactions, platformByHash, {
      dateRange,
      customStart,
      customEnd,
      includePlatform,
      includeShielded,
    }),
    [transactions, platformByHash, dateRange, customStart, customEnd, includePlatform, includeShielded],
  )

  const counts = useMemo(
    () => summarizeExportRows(filtered, platformByHash),
    [filtered, platformByHash],
  )

  const invalidCustomRange = dateRange === 'custom' && customStart !== '' && customEnd !== '' && customStart > customEnd

  const handleExport = async (): Promise<void> => {
    if (exporting || counts.total === 0 || invalidCustomRange) return
    setExporting(true)
    try {
      const options = {
        fiatRate,
        fiatCurrency: currency,
        platformByHash,
      }
      const csv = format === 'tax'
        ? taxTransactionsToCsv(filtered, notes, options)
        : standardTransactionsToCsv(filtered, notes, options)
      const fileName = buildExportFileName(format, network, dateRange)
      const saved = await API.saveTextFile(fileName, csv)
      if (saved) {
        toast.success(`**Export complete** Saved ${counts.total} ${counts.total === 1 ? 'transaction' : 'transactions'}`)
        onClose()
      }
    } catch (err) {
      toast.error(`**Export failed** ${getErrorMessage(err)}`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={'Export transactions'}
      description={'Choose a CSV format, date range, and which transaction layers to include.'}
      size={ModalSize.Md}
    >
      <div className={'mt-5 flex flex-col gap-5'}>
        <div className={'flex flex-col gap-2'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
            Format
          </Text>
          <SegmentedControl
            ariaLabel={'Export format'}
            appearance={SegmentedControlAppearance.Boxed}
            options={EXPORT_FORMAT_OPTIONS}
            value={format}
            onChange={setFormat}
            className={'w-full [&>button]:flex-1'}
          />
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {format === 'tax'
              ? 'Separate received/sent columns, fees, fiat value, inferred or custom tax categories, and private notes.'
              : 'Full ledger history across selected chains with amounts, fees, status, tax category, and private notes.'}
          </Text>
        </div>

        <div className={'flex flex-col gap-2'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
            Date range
          </Text>
          <SegmentedControl
            ariaLabel={'Export date range'}
            appearance={SegmentedControlAppearance.Boxed}
            options={EXPORT_DATE_RANGE_OPTIONS}
            value={dateRange}
            onChange={setDateRange}
            className={'w-full [&>button]:flex-1'}
          />
          {dateRange === 'custom' && (
            <div className={'mt-1 grid grid-cols-2 gap-3'}>
              <label className={'flex flex-col gap-1'}>
                <Text size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'tracking-[.06em]'}>
                  From
                </Text>
                <input
                  type={'date'}
                  value={customStart}
                  onChange={(event) => setCustomStart(event.target.value)}
                  className={'h-10 rounded-xl border border-dash-primary-dark-blue/15 dark:border-white/20 bg-transparent px-3 text-sm font-medium text-dash-primary-dark-blue dark:text-white focus:border-dash-brand dark:focus:border-dash-mint focus:outline-none'}
                />
              </label>
              <label className={'flex flex-col gap-1'}>
                <Text size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'tracking-[.06em]'}>
                  To
                </Text>
                <input
                  type={'date'}
                  value={customEnd}
                  onChange={(event) => setCustomEnd(event.target.value)}
                  className={'h-10 rounded-xl border border-dash-primary-dark-blue/15 dark:border-white/20 bg-transparent px-3 text-sm font-medium text-dash-primary-dark-blue dark:text-white focus:border-dash-brand dark:focus:border-dash-mint focus:outline-none'}
                />
              </label>
            </div>
          )}
          {invalidCustomRange && (
            <Text size={12} weight={'medium'} className={'text-dash-red'}>
              Start date must be on or before end date.
            </Text>
          )}
        </div>

        <div className={'flex flex-col gap-2.5'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
            Include layers
          </Text>
          <div className={'flex flex-col gap-2.5'}>
            <Checkbox
              checked={includePlatform}
              onChange={setIncludePlatform}
              label={<Text size={12} weight={'medium'} color={'brand'}>Include Platform transactions</Text>}
            />
            <Checkbox
              checked={includeShielded}
              onChange={setIncludeShielded}
              label={<Text size={12} weight={'medium'} color={'brand'}>Include Shielded transactions</Text>}
            />
          </div>
        </div>

        <div className={`${SURFACE_SECTION} flex flex-col gap-2`}>
          <div className={'flex items-baseline justify-between gap-3'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
              Ready to export
            </Text>
            <Text size={14} weight={'extrabold'} color={'brand'}>
              {counts.total} {counts.total === 1 ? 'row' : 'rows'}
            </Text>
          </div>
          <div className={'flex flex-wrap items-center gap-2'}>
            <span className={'rounded-md dash-block-accent-5 px-2 py-1 text-xs font-medium text-dash-primary-dark-blue/80 dark:text-white/80'}>
              Core: {counts.core}
            </span>
            <span className={'rounded-md dash-block-accent-5 px-2 py-1 text-xs font-medium text-dash-primary-dark-blue/80 dark:text-white/80'}>
              Platform: {counts.platform}
            </span>
            <span className={'rounded-md dash-block-accent-5 px-2 py-1 text-xs font-medium text-dash-primary-dark-blue/80 dark:text-white/80'}>
              Shielded: {counts.shielded}
            </span>
          </div>
        </div>

        {format === 'tax' && (
          <Alert
            tone={fiatRate && fiatRate > 0 ? AlertTone.Info : AlertTone.Warning}
            icon={<InfoCircleIcon size={16} color={'currentColor'} />}
            title={fiatRate && fiatRate > 0 ? 'Current exchange rate used' : 'Exchange rate unavailable'}
            description={
              fiatRate && fiatRate > 0
                ? `Historical spot prices are not stored locally, so Fiat Value uses the current ${currency.toUpperCase()} rate.`
                : 'Fiat Value columns will be left blank until exchange rates finish loading.'
            }
          />
        )}
      </div>

      <ModalActions
        secondary={{ label: 'Cancel', onClick: onClose, disabled: exporting }}
        primary={{
          label: exporting ? 'Exporting…' : 'Export CSV',
          onClick: () => void handleExport(),
          disabled: counts.total === 0 || invalidCustomRange,
          loading: exporting,
        }}
      />
    </Modal>
  )
}
