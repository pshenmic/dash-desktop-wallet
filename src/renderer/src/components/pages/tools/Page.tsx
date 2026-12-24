import { useSearchParams } from 'react-router-dom'
import PageHeader from '@renderer/components/ui/PageHeader'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import { TOOLS_PARAMS, TOOLS_TAB_LABELS } from '@renderer/constants/tools'
import { useI18n } from '@renderer/contexts/I18nContext'
import { ToolsTab } from '@renderer/enums/Tools'
import type { ToolsPageProps } from '@renderer/types/Tools'
import { enumParam, withParams } from '@renderer/utils/searchParams'
import SignVerifyTab from './SignVerifyTab'
import PsbtTab from './PsbtTab'
import ConsoleTab from './ConsoleTab'
import InformationTab from './InformationTab'
import PeersTab from './PeersTab'
import RepairTab from './RepairTab'
import AddressBookTab from './AddressBookTab'

const TOOLS_TAB_ITEMS = [
  { value: ToolsTab.SignVerify, label: TOOLS_TAB_LABELS[ToolsTab.SignVerify] },
  { value: ToolsTab.Psbt, label: TOOLS_TAB_LABELS[ToolsTab.Psbt] },
  { value: ToolsTab.Console, label: TOOLS_TAB_LABELS[ToolsTab.Console] },
  { value: ToolsTab.Information, label: TOOLS_TAB_LABELS[ToolsTab.Information] },
  { value: ToolsTab.Peers, label: TOOLS_TAB_LABELS[ToolsTab.Peers] },
  { value: ToolsTab.Repair, label: TOOLS_TAB_LABELS[ToolsTab.Repair] },
  { value: ToolsTab.AddressBook, label: TOOLS_TAB_LABELS[ToolsTab.AddressBook] },
] as const

export default function ToolsPage({ walletId }: ToolsPageProps): React.JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams()
  const { t } = useI18n()
  const tab = enumParam(ToolsTab, searchParams.get(TOOLS_PARAMS.tab), ToolsTab.SignVerify)

  const selectTab = (next: ToolsTab): void => {
    setSearchParams(prev => withParams(prev, {
      [TOOLS_PARAMS.tab]: next === ToolsTab.SignVerify ? null : next,
    }), { replace: true })
  }

  return (
    <div className={'relative flex flex-col pb-12'}>
      <div className={'px-12'}>
        <PageHeader
          title={t('pages.tools.title')}
          subtitle={t('pages.tools.subtitle')}
        />

        <div className={`relative flex flex-col gap-5 rounded-3xl p-4 sm:p-[0.9375rem]! ${SURFACE_PANEL}`}>
          <div className={'flex flex-wrap items-center justify-between gap-3 border-b border-dash-primary-dark-blue/10 dark:border-white/12'}>
            <div role={'tablist'} aria-label={t('pages.tools.title')} className={'flex flex-wrap items-center gap-7'}>
              {TOOLS_TAB_ITEMS.map((item) => {
                const active = tab === item.value
                return (
                  <button
                    key={item.value}
                    type={'button'}
                    role={'tab'}
                    aria-selected={active}
                    data-state={active ? 'active' : 'inactive'}
                    onClick={() => selectTab(item.value)}
                    className={
                      'relative -mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-transparent pb-2.5 text-2xl font-medium tracking-[-0.03em] transition-colors ' +
                      'after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-transparent after:transition-colors ' +
                      'data-[state=active]:border-dash-brand data-[state=active]:text-dash-primary-dark-blue data-[state=active]:after:bg-dash-brand ' +
                      'data-[state=inactive]:text-dash-primary-dark-blue/35 data-[state=inactive]:hover:text-dash-primary-dark-blue/60 ' +
                      'dark:data-[state=active]:border-dash-mint dark:data-[state=active]:text-white dark:data-[state=active]:after:bg-dash-mint ' +
                      'dark:data-[state=inactive]:text-white/35 dark:data-[state=inactive]:hover:text-white/60'
                    }
                  >
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {tab === ToolsTab.SignVerify && <SignVerifyTab walletId={walletId} />}
          {tab === ToolsTab.Psbt && <PsbtTab walletId={walletId} />}
          <div className={tab === ToolsTab.Console ? 'contents' : 'hidden'}>
            <ConsoleTab walletId={walletId} />
          </div>
          {tab === ToolsTab.Information && <InformationTab walletId={walletId} />}
          {tab === ToolsTab.Peers && <PeersTab walletId={walletId} />}
          {tab === ToolsTab.Repair && <RepairTab walletId={walletId} />}
          {tab === ToolsTab.AddressBook && <AddressBookTab walletId={walletId} />}
        </div>
      </div>
    </div>
  )
}
