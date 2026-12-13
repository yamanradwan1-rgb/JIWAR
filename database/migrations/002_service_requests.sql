-- One guest-owned service draft and its immutable submissions. Scope comes from
-- the authenticated server transaction, never from the caller's wire payload.
CREATE TABLE jiwar.service_drafts (
  org_id text NOT NULL,
  property_id text NOT NULL,
  stay_id text NOT NULL CHECK (stay_id <> ''),
  subject_id text NOT NULL CHECK (subject_id <> ''),
  draft_id text NOT NULL CHECK (draft_id <> ''),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision BETWEEN 1 AND 9007199254740991),
  PRIMARY KEY (org_id, property_id, stay_id, draft_id),
  UNIQUE (org_id, property_id, stay_id, subject_id, draft_id),
  FOREIGN KEY (org_id, property_id) REFERENCES jiwar.properties (org_id, property_id)
);

CREATE TABLE jiwar.service_requests (
  org_id text NOT NULL,
  property_id text NOT NULL,
  stay_id text NOT NULL,
  subject_id text NOT NULL,
  reference uuid NOT NULL DEFAULT gen_random_uuid(),
  draft_id text NOT NULL,
  draft_revision bigint NOT NULL CHECK (draft_revision BETWEEN 1 AND 9007199254740991),
  original_key text NOT NULL CHECK (original_key <> ''),
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  service_id text NOT NULL CHECK (service_id <> ''),
  review_revision text NOT NULL CHECK (review_revision <> ''),
  department_id text NOT NULL CHECK (department_id <> ''),
  quantity bigint NOT NULL CHECK (quantity BETWEEN 1 AND 9007199254740991),
  note text,
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor BETWEEN 0 AND 9007199254740991),
  total_minor bigint GENERATED ALWAYS AS (quantity * unit_price_minor) STORED
    CHECK (total_minor BETWEEN 0 AND 9007199254740991),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  created_at_ms bigint NOT NULL,
  PRIMARY KEY (org_id, property_id, stay_id, subject_id, reference),
  UNIQUE (org_id, property_id, reference),
  CONSTRAINT service_requests_draft_unique
    UNIQUE (org_id, property_id, stay_id, draft_id, draft_revision),
  FOREIGN KEY (org_id, property_id, stay_id, subject_id, draft_id)
    REFERENCES jiwar.service_drafts (org_id, property_id, stay_id, subject_id, draft_id)
);

-- Multiple transport keys may converge on one reviewed draft, never the reverse.
CREATE TABLE jiwar.service_keys (
  org_id text NOT NULL,
  property_id text NOT NULL,
  stay_id text NOT NULL,
  subject_id text NOT NULL,
  operation text NOT NULL CHECK (operation = 'submit'),
  operation_key text NOT NULL CHECK (operation_key <> ''),
  reference uuid NOT NULL,
  CONSTRAINT service_keys_pkey PRIMARY KEY (org_id, property_id, subject_id, operation, operation_key),
  FOREIGN KEY (org_id, property_id, stay_id, subject_id, reference)
    REFERENCES jiwar.service_requests (org_id, property_id, stay_id, subject_id, reference)
);

-- The first event is the audit record. Neither the note nor the operation key
-- belongs in the history or delivery queue.
CREATE TABLE jiwar.service_history (
  org_id text NOT NULL,
  property_id text NOT NULL,
  stay_id text NOT NULL,
  subject_id text NOT NULL,
  event_id uuid NOT NULL DEFAULT gen_random_uuid(),
  reference uuid NOT NULL,
  version bigint NOT NULL CHECK (version >= 1),
  state text NOT NULL CHECK (state = 'new'),
  actor_kind text NOT NULL CHECK (actor_kind = 'guest'),
  department_id text NOT NULL CHECK (department_id <> ''),
  created_at_ms bigint NOT NULL,
  PRIMARY KEY (org_id, property_id, stay_id, subject_id, event_id),
  UNIQUE (org_id, property_id, stay_id, subject_id, reference, version),
  FOREIGN KEY (org_id, property_id, stay_id, subject_id, reference)
    REFERENCES jiwar.service_requests (org_id, property_id, stay_id, subject_id, reference)
);

CREATE TABLE jiwar.service_outbox (
  org_id text NOT NULL,
  property_id text NOT NULL,
  stay_id text NOT NULL,
  subject_id text NOT NULL,
  event_id uuid NOT NULL,
  ready_at_ms bigint NOT NULL,
  PRIMARY KEY (org_id, property_id, stay_id, subject_id, event_id),
  FOREIGN KEY (org_id, property_id, stay_id, subject_id, event_id)
    REFERENCES jiwar.service_history (org_id, property_id, stay_id, subject_id, event_id)
);

-- The server applies the current grant and service rules before access.
-- RLS independently constrains each relation to its full transaction scope.
DO $policies$
DECLARE
  relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY[
    'service_drafts', 'service_requests', 'service_keys', 'service_history', 'service_outbox'
  ] LOOP
    EXECUTE format('ALTER TABLE jiwar.%I ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('ALTER TABLE jiwar.%I FORCE ROW LEVEL SECURITY', relation_name);
    -- FOR ALL reuses USING as the check on new rows.
    EXECUTE format($sql$
      CREATE POLICY service_guest_scope ON jiwar.%I FOR ALL TO jiwar_runtime
      USING (org_id = NULLIF(current_setting('jiwar.org_id', true), '')
         AND property_id = NULLIF(current_setting('jiwar.property_id', true), '')
         AND stay_id = NULLIF(current_setting('jiwar.stay_id', true), '')
         AND subject_id = NULLIF(current_setting('jiwar.subject_id', true), ''))
    $sql$, relation_name);
  END LOOP;
END
$policies$;

-- The only update permission is on the draft revision for row locking.
GRANT SELECT, UPDATE (revision) ON jiwar.service_drafts TO jiwar_runtime;
GRANT SELECT, INSERT ON jiwar.service_requests, jiwar.service_keys,
  jiwar.service_history, jiwar.service_outbox TO jiwar_runtime;
