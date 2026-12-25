import type {
  ContestedResourceVoteChoice,
  ContestedResourceVoteRequest,
  MasternodeDto,
} from '@renderer/api/types'
import type { NameContest } from '@renderer/types/NameContests'
import type { SegmentOption } from '@renderer/types/SegmentedControl'

export interface DaoPageProps {
  walletId: string
}

export interface DaoFilterSectionProps<T extends string> {
  label: string
  options: SegmentOption<T>[]
  selected: T
  onSelect: (value: T) => void
}

export interface DaoFilterProps<TSegment extends string, TSort extends string> {
  segmentOptions: SegmentOption<TSegment>[]
  segment: TSegment
  defaultSegment: TSegment
  onSegmentChange: (segment: TSegment) => void
  sortOptions: SegmentOption<TSort>[]
  sort: TSort
  defaultSort: TSort
  onSortChange: (sort: TSort) => void
  onClear: () => void
}

export interface MergedNameContest extends NameContest {
  voteRequest: ContestedResourceVoteRequest | null
}

export interface ContestVoteRunItem {
  proTxHash: string
  stHash: string | null
  error: string | null
}

export interface VoteContestModalProps {
  walletId: string
  contest: MergedNameContest
  open: boolean
  onClose: () => void
}

export interface PlatformVotingEligibility {
  eligible: MasternodeDto[]
  ineligible: Array<{ node: MasternodeDto; reason: string }>
}

export type ContestVoteOption = {
  key: string
  choice: ContestedResourceVoteChoice
  label: string
}
