/** Directed refresh only. No identity, reference, order state or free text on the channel.
 * Snapshot the authorized resource on first connection, stale cursor or changed scope.
 * Only advance to the returned cursor after applying the authorized read. */
export type NoticeQueryV1 = Readonly<{ cursor?: string }>;
export type NoticeReadV1 =
  | Readonly<{ kind:'snapshot'|'invalidate'|'current'; cursor:string }>
  | Readonly<{ kind:'invalid'|'denied'|'signed_out'|'unavailable' }>;
