import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@renderer/components/dash-ui-kit-extended'
import PageHeader from '@renderer/components/ui/PageHeader'
import PageTabs from '@renderer/components/ui/PageTabs'
import { CONTESTED_RESOURCES_REFRESH_MS, DAO_PARAMS, DAO_TAB_LABELS } from '@renderer/constants/dao'
import { GOVERNANCE_CLOCK_COPY, PROPOSALS_PAGE_SIZE } from '@renderer/constants/governanceProposals'
import { CONTESTS_PAGE_SIZE } from '@renderer/constants/nameContests'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useI18n } from '@renderer/contexts/I18nContext'
import { DaoTab } from '@renderer/enums/Dao'
import { ContestSegment, ContestSort, ProposalSegment, ProposalSort } from '@renderer/enums/Masternodes'
import { refreshContestedResources } from '@renderer/hooks/useContestedResources'
import { refreshDashPay } from '@renderer/hooks/useDashPayRefresh'
import { useDetailScrollRestore } from '@renderer/hooks/useDetailScrollRestore'
import {
  refreshGovernanceClock,
  refreshGovernanceProposals,
  refreshMyProposals,
  useGovernanceClock,
} from '@renderer/hooks/useGovernanceProposals'
import { useNow } from '@renderer/hooks/useNow'
import type { DaoPageProps } from '@renderer/types/Dao'
import type { MasternodesNavigationState } from '@renderer/types/MasternodeNodes'
import { enumParam, withParams } from '@renderer/utils/searchParams'
import ContestDetail from './contested-resources/ContestDetail'
import ContestsTab from './contested-resources/ContestsTab'
import CreateProposalWizard from './proposals/CreateProposalWizard'
import ProposalDetail from './proposals/ProposalDetail'
import ProposalsTab from './proposals/ProposalsTab'

export default function DaoPage({ walletId }: DaoPageProps): React.JSX.Element {
  const { status } = useAuth()
  const { t } = useI18n()
  const network = status?.network ?? undefined
  const now = useNow()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [proposalQuery, setProposalQuery] = useState('')
  const [proposalVisibleCount, setProposalVisibleCount] = useState(PROPOSALS_PAGE_SIZE)
  const [proposalSort, setProposalSort] = useState(ProposalSort.EndingSoon)
  const [contestQuery, setContestQuery] = useState('')
  const [contestVisibleCount, setContestVisibleCount] = useState(CONTESTS_PAGE_SIZE)
  const [contestSort, setContestSort] = useState(ContestSort.EndingSoon)
  const { clock } = useGovernanceClock(walletId)

  const tab = enumParam(DaoTab, searchParams.get(DAO_PARAMS.tab), DaoTab.Proposals)
  const segment = searchParams.get(DAO_PARAMS.segment)
  const detailParam = tab === DaoTab.Proposals ? DAO_PARAMS.proposal : DAO_PARAMS.contest
  const detail = searchParams.get(detailParam)
  const creating = searchParams.get(DAO_PARAMS.create) === '1'
  const saveListScroll = useDetailScrollRestore(creating ? 'create' : detail)

  useEffect(() => {
    const timer = setInterval(() => {
      refreshGovernanceProposals(walletId).catch(() => {})
      refreshGovernanceClock(walletId).catch(() => {})
      refreshMyProposals(walletId).catch(() => {})
      refreshContestedResources(walletId).catch(() => {})
      refreshDashPay(walletId).catch(() => {})
    }, CONTESTED_RESOURCES_REFRESH_MS)
    return () => clearInterval(timer)
  }, [walletId])

  const selectTab = (next: DaoTab, nextSegment: ProposalSegment | ContestSegment | null): void => {
    setProposalVisibleCount(PROPOSALS_PAGE_SIZE)
    setContestVisibleCount(CONTESTS_PAGE_SIZE)
    setSearchParams(prev => withParams(prev, {
      [DAO_PARAMS.tab]: next === DaoTab.Proposals ? null : next,
      [DAO_PARAMS.segment]: nextSegment,
      [DAO_PARAMS.proposal]: null,
      [DAO_PARAMS.contest]: null,
      [DAO_PARAMS.create]: null,
    }), { replace: true })
  }

  const selectProposals = (next: ProposalSegment): void => selectTab(DaoTab.Proposals, next)
  const selectContests = (next: ContestSegment): void => selectTab(DaoTab.ContestedResources, next)

  const openCreate = (): void => {
    saveListScroll()
    setSearchParams(prev => withParams(prev, {
      [DAO_PARAMS.tab]: null,
      [DAO_PARAMS.proposal]: null,
      [DAO_PARAMS.contest]: null,
      [DAO_PARAMS.create]: '1',
    }))
  }

  const closeCreate = (): void => {
    setSearchParams(prev => withParams(prev, { [DAO_PARAMS.create]: null }), { replace: true })
  }

  const finishCreate = (): void => {
    setSearchParams(prev => withParams(prev, {
      [DAO_PARAMS.tab]: null,
      [DAO_PARAMS.segment]: ProposalSegment.Mine,
      [DAO_PARAMS.proposal]: null,
      [DAO_PARAMS.create]: null,
    }), { replace: true })
  }

  const openDetail = (value: string): void => {
    saveListScroll()
    const state: MasternodesNavigationState = { fromList: true }
    setSearchParams(prev => withParams(prev, { [detailParam]: value }), { state })
  }

  const closeDetail = (): void => {
    if ((location.state as MasternodesNavigationState | null)?.fromList === true) {
      navigate(-1)
      return
    }
    setSearchParams(prev => withParams(prev, { [detailParam]: null }), { replace: true })
  }

  const items = [
    {
      value: DaoTab.Proposals,
      label: DAO_TAB_LABELS[DaoTab.Proposals],
      content: (
        <ProposalsTab
          walletId={walletId}
          network={network}
          now={now}
          segment={enumParam(ProposalSegment, segment, ProposalSegment.Active)}
          onSegmentChange={selectProposals}
          query={proposalQuery}
          onQueryChange={(query) => { setProposalQuery(query); setProposalVisibleCount(PROPOSALS_PAGE_SIZE) }}
          sort={proposalSort}
          onSortChange={(sort) => { setProposalSort(sort); setProposalVisibleCount(PROPOSALS_PAGE_SIZE) }}
          visibleCount={proposalVisibleCount}
          onShowMore={() => setProposalVisibleCount(count => count + PROPOSALS_PAGE_SIZE)}
          onOpenProposal={openDetail}
          onCreateProposal={openCreate}
        />
      ),
    },
    {
      value: DaoTab.ContestedResources,
      label: DAO_TAB_LABELS[DaoTab.ContestedResources],
      content: (
        <ContestsTab
          walletId={walletId}
          network={network}
          now={now}
          segment={enumParam(ContestSegment, segment, ContestSegment.Open)}
          onSegmentChange={selectContests}
          query={contestQuery}
          onQueryChange={(query) => { setContestQuery(query); setContestVisibleCount(CONTESTS_PAGE_SIZE) }}
          sort={contestSort}
          onSortChange={(sort) => { setContestSort(sort); setContestVisibleCount(CONTESTS_PAGE_SIZE) }}
          visibleCount={contestVisibleCount}
          onShowMore={() => setContestVisibleCount(count => count + CONTESTS_PAGE_SIZE)}
          onOpenContest={openDetail}
        />
      ),
    },
  ]

  return (
    <div className={'relative flex flex-col pb-12'}>
      <div className={'px-12'}>
        {creating ? (
          <CreateProposalWizard
            walletId={walletId}
            network={network}
            clock={clock}
            onBack={closeCreate}
            onCreated={finishCreate}
          />
        ) : detail != null ? (
          tab === DaoTab.Proposals
            ? <ProposalDetail key={detail} walletId={walletId} now={now} proposalHash={detail} onBack={closeDetail} />
            : <ContestDetail key={detail} walletId={walletId} now={now} normalizedLabel={detail} onBack={closeDetail} />
        ) : (
          <>
            <PageHeader
              title={t('pages.dao.title')}
              subtitle={t('pages.dao.subtitle')}
              actions={(
                <Button type={'button'} size={'compact'} colorScheme={'primary'} onClick={openCreate}>
                  {GOVERNANCE_CLOCK_COPY.createButton}
                </Button>
              )}
            />
            <div className={`relative ${SURFACE_PANEL}`}>
              <PageTabs items={items} value={tab} onValueChange={value => selectTab(enumParam(DaoTab, value, DaoTab.Proposals), null)} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
