import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { API } from '@renderer/api'
import type { ExploreAction, MerchantDetailDto } from '@renderer/api/types'
import { Button, ExternalLinkIcon, WebIcon } from '@renderer/components/dash-ui-kit-extended'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import Spinner from '@renderer/components/ui/Spinner'
import { toast } from '@renderer/components/ui/Toast'
import { EXPLORE_COPY, MONOGRAM_TONE_CLASSES } from '@renderer/constants/explore'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { MerchantDetailModalProps } from '@renderer/types/Explore'
import {
  detectDistanceUnit,
  formatDiscountBps,
  formatDistance,
  merchantMonogram,
  monogramToneIndex,
} from '@renderer/utils/exploreDirectory'

export default function MerchantDetailModal({
  merchant,
  at,
  onClose,
}: MerchantDetailModalProps): React.JSX.Element {
  const { status } = useAuth()
  const navigate = useNavigate()
  const network = status?.network ?? 'mainnet'
  const [detail, setDetail] = useState<MerchantDetailDto | null>(null)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const unit = detectDistanceUnit()

  useEffect(() => {
    if (!merchant) {
      setDetail(null)
      setLogoUrl(null)
      return
    }
    let cancelled = false
    setLoading(true)
    void API.getExploreMerchantDetail(network, merchant.merchantId, at)
      .then((res) => {
        if (!cancelled) setDetail(res)
      })
      .catch(() => {
        if (!cancelled) setDetail(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    if (merchant.hasLogo) {
      void API.fetchExploreLogo(network, merchant.merchantId)
        .then((url) => {
          if (!cancelled) setLogoUrl(url)
        })
        .catch(() => {})
    } else {
      setLogoUrl(null)
    }
    return () => {
      cancelled = true
    }
  }, [merchant, network, at])

  const openAction = async (id: number, action: ExploreAction): Promise<void> => {
    const key = `${id}:${action}`
    setActionBusy(key)
    try {
      await API.openExploreAction(network, 'merchant', id, action)
    } catch {
      toast.error('Could not open action.')
    } finally {
      setActionBusy(null)
    }
  }

  const summary = detail?.summary ?? merchant
  const discountLabel = summary ? formatDiscountBps(summary.discountBps) : null
  const primaryLocation = detail?.locations[0] ?? null
  const primaryRowId = primaryLocation?.id ?? summary?.rowId ?? 0

  return (
    <Modal
      open={merchant != null}
      onClose={onClose}
      title={summary?.name ?? 'Merchant'}
      size={ModalSize.Md}
    >
      {summary && (
        <div className={'mt-4 flex flex-col gap-5'}>
          <div className={'flex items-center gap-3.5'}>
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={summary.name}
                className={'size-12 shrink-0 rounded-2xl border border-dash-primary-dark-blue/10 bg-white object-contain p-1 dark:border-white/12'}
              />
            ) : (
              <span
                className={`flex size-12 shrink-0 items-center justify-center rounded-2xl text-base font-bold ${MONOGRAM_TONE_CLASSES[monogramToneIndex(summary.name, MONOGRAM_TONE_CLASSES.length)]}`}
              >
                {merchantMonogram(summary.name)}
              </span>
            )}
            <div className={'flex min-w-0 flex-col gap-1.5'}>
              <div className={'flex flex-wrap items-center gap-1.5'}>
                <CustomBadge
                  variant={summary.payment === 'dash' ? 'accent' : 'muted'}
                  text={summary.payment === 'dash' ? 'Dash' : 'Gift Card'}
                />
                {discountLabel && <CustomBadge variant={'premium'} text={discountLabel} />}
                <CustomBadge
                  variant={'muted'}
                  text={
                    summary.kind === 'online'
                      ? 'Online'
                      : summary.kind === 'both'
                        ? 'Online & Store'
                        : 'In store'
                  }
                />
              </div>
              {summary.locations > 0 && (
                <span className={'text-xs text-dash-primary-dark-blue/55 dark:text-white/55'}>
                  {summary.locations} {summary.locations === 1 ? 'location' : 'locations'}
                </span>
              )}
            </div>
          </div>

          {loading ? (
            <div className={'flex items-center justify-center py-6'}>
              <Spinner size={22} className={'text-dash-brand dark:text-dash-mint'} />
            </div>
          ) : (
            <>
              <div className={'flex flex-wrap items-center gap-2'}>
                {detail?.website && (
                  <Button
                    type={'button'}
                    size={'sm'}
                    variant={'outline'}
                    colorScheme={'primary-light'}
                    disabled={actionBusy !== null}
                    onClick={() => void openAction(primaryRowId, 'website')}
                    className={'h-9 gap-1.5 rounded-xl px-3.5'}
                  >
                    <WebIcon size={14} color={'currentColor'} />
                    {EXPLORE_COPY.website}
                  </Button>
                )}
                {detail?.phone && (
                  <Button
                    type={'button'}
                    size={'sm'}
                    variant={'outline'}
                    colorScheme={'primary-light'}
                    disabled={actionBusy !== null}
                    onClick={() => void openAction(primaryRowId, 'call')}
                    className={'h-9 rounded-xl px-3.5'}
                  >
                    {EXPLORE_COPY.call}
                  </Button>
                )}
                {primaryLocation && detail && detail.locations.length === 1 && (
                  <Button
                    type={'button'}
                    size={'sm'}
                    variant={'outline'}
                    colorScheme={'primary-light'}
                    disabled={actionBusy !== null}
                    onClick={() => void openAction(primaryLocation.id, 'directions')}
                    className={'h-9 gap-1.5 rounded-xl px-3.5'}
                  >
                    <ExternalLinkIcon size={12} color={'currentColor'} />
                    {EXPLORE_COPY.directions}
                  </Button>
                )}
                {summary.payment === 'dash' && (
                  <Button
                    type={'button'}
                    size={'sm'}
                    colorScheme={'brand'}
                    onClick={() => {
                      onClose()
                      navigate('/send')
                    }}
                    className={'h-9 rounded-xl px-4'}
                  >
                    {EXPLORE_COPY.payNow}
                  </Button>
                )}
              </div>

              {detail && detail.providers.length > 0 && (
                <div className={'flex flex-col gap-2'}>
                  <span className={'text-xs font-semibold tracking-wide text-dash-primary-dark-blue/50 uppercase dark:text-white/50'}>
                    {EXPLORE_COPY.sellers}
                  </span>
                  <div className={'flex flex-col gap-1.5'}>
                    {detail.providers.map((p) => {
                      const offerDiscount = formatDiscountBps(p.discountBps)
                      return (
                        <div key={p.provider} className={`flex items-center justify-between ${SURFACE_ROW}`}>
                          <div className={'flex items-center gap-2'}>
                            <span className={'text-sm font-semibold dash-text-default'}>{p.provider}</span>
                            {p.denominations && (
                              <span className={'text-xs text-dash-primary-dark-blue/50 dark:text-white/50'}>
                                {p.denominations === 'fixed' ? 'Fixed' : 'Custom range'}
                              </span>
                            )}
                          </div>
                          {offerDiscount && <CustomBadge variant={'premium'} text={offerDiscount} />}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {detail && detail.locations.length > 0 && (
                <div className={'flex flex-col gap-2'}>
                  <span className={'text-xs font-semibold tracking-wide text-dash-primary-dark-blue/50 uppercase dark:text-white/50'}>
                    {EXPLORE_COPY.locations}
                  </span>
                  <div className={'flex max-h-56 flex-col gap-1.5 overflow-y-auto pr-1'}>
                    {detail.locations.map((loc) => {
                      const street = loc.address[0] ?? summary.name
                      const place = [loc.city, loc.territory].filter(Boolean).join(', ')
                      const dist = formatDistance(loc.distanceKm, unit)
                      return (
                        <div key={loc.id} className={`flex items-center justify-between gap-3 ${SURFACE_ROW}`}>
                          <div className={'flex min-w-0 flex-col'}>
                            <span className={'truncate text-sm font-medium dash-text-default'}>{street}</span>
                            {place && (
                              <span className={'truncate text-xs text-dash-primary-dark-blue/55 dark:text-white/55'}>
                                {place}
                              </span>
                            )}
                          </div>
                          <div className={'flex shrink-0 items-center gap-2'}>
                            {dist && (
                              <span className={'text-xs font-medium tabular-nums text-dash-primary-dark-blue/55 dark:text-white/55'}>
                                {dist}
                              </span>
                            )}
                            <button
                              type={'button'}
                              disabled={actionBusy !== null}
                              onClick={() => void openAction(loc.id, 'directions')}
                              className={'cursor-pointer rounded-lg bg-dash-brand/10 px-2.5 py-1 text-xs font-medium text-dash-brand transition-colors hover:bg-dash-brand/16 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
                            >
                              {EXPLORE_COPY.directions}
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  )
}
