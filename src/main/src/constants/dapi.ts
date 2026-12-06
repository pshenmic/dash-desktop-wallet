export const DAPI_URL_PROTOCOL_PATTERN = /^https?$/

// Matched against the parsed hostname, which keeps IPv6 brackets and turns IPv4 shorthands into dotted quads.
export const DAPI_URL_HOSTNAME_PATTERN = /^(\d{1,3}(\.\d{1,3}){3}|\[[\da-f:.]+\])$/i

// Longest a platform request waits for the worker's first probed evonodes
export const DAPI_URLS_WAIT_MS = 20_000

// Longest an evonode gets to report its own PoSe score before it is shown without one
export const EVONODE_STATUS_TIMEOUT_MS = 5_000

// A PoSe score moves with block activity, not seconds; re-asking over DAPI on
// every discovery tick would put an HTTPS request on each evonode every two minutes.
export const EVONODE_STATUS_REFRESH_MS = 10 * 60_000

// A registration preview may run several times in a row. The wallet history a
// platform node id check walks is reused for this long before asking again.
export const PLATFORM_NODE_HISTORY_TTL_MS = 30_000
