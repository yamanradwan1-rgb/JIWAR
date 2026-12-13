/** Display hints only. Never send this back as proof of identity, grants or a valid stay. */
export type SessionAudienceV1 = 'guest' | 'staff';
export type SessionViewV1 =
  | Readonly<{
      version: 1;
      kind: 'active';
      audience: SessionAudienceV1;
      /** Epoch milliseconds. The client may hide expired content, never extend server authority. */
      expiresAt: number;
    }>
  | Readonly<{ version: 1; kind: 'signed_out' | 'unavailable' | 'step_up' }>; // step_up: staff only
