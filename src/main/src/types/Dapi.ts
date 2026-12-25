import type {DapiUrlStatus} from '../../platform/types/messages'

export interface DapiNodeStatus extends DapiUrlStatus {
  countryCode: string | null
}
