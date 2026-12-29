import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {DocumentWASM} from 'dash-platform-sdk/types.js'
import {DashPlatformSDK} from 'dash-platform-sdk'
import {DPNS_PARENT_DOMAIN} from '../../constants'

export async function findDomain(sdk: DashPlatformSDK, label: string): Promise<DocumentWASM | undefined> {
  const [domain] = await sdk.documents.query(
    DPNS_DATA_CONTRACT_ID,
    'domain',
    [
      ['normalizedParentDomainName', '==', DPNS_PARENT_DOMAIN],
      ['normalizedLabel', '==', sdk.names.normalizeLabel(label)],
    ],
    undefined,
    1,
  )
  // Proved query results decode without a document type name, which transitions require.
  if (domain != null) domain.documentTypeName = 'domain'
  return domain
}
