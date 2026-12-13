-- Existing enrollments gain no authority. Management appointments and grant
-- validity remain outside the runtime roster editor.
ALTER TABLE jiwar.staff_grants
  ADD COLUMN can_manage_staff boolean NOT NULL DEFAULT false
    CHECK (NOT can_manage_staff OR department_id = 'office'),
  ADD COLUMN can_manage_campaigns boolean NOT NULL DEFAULT false
    CHECK (NOT can_manage_campaigns OR department_id = 'marketing');

-- Only the server's locked office operation selects these transaction-local
-- target coordinates. USING also serves as WITH CHECK for the resulting row.
CREATE POLICY staff_roster_target ON jiwar.staff_grants FOR ALL TO jiwar_runtime
  USING (
    current_setting('jiwar.stay_id',true) = ''
    AND current_setting('jiwar.department_id',true) = 'office'
    AND org_id = NULLIF(current_setting('jiwar.org_id',true),'')
    AND property_id = NULLIF(current_setting('jiwar.property_id',true),'')
    AND subject_id::text = current_setting('jiwar.roster_target',true)
    AND subject_id::text <> NULLIF(current_setting('jiwar.subject_id',true),'')
    AND department_id IN (current_setting('jiwar.roster_source',true),current_setting('jiwar.roster_destination',true))
    AND department_id IN ('reception','housekeeping','maintenance','food-beverage','marketing')
    AND NOT can_manage_property AND NOT can_manage_staff
  );
GRANT UPDATE (active,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill,can_manage_stays,can_manage_campaigns)
  ON jiwar.staff_grants TO jiwar_runtime;

-- One immutable revision per affected row. Both halves of a transfer share
-- change_id and the database decision instant. No free-text staff or guest data.
CREATE TABLE jiwar.staff_grant_history (
  org_id text NOT NULL,
  property_id text NOT NULL,
  department_id text NOT NULL,
  subject_id uuid NOT NULL,
  revision bigint NOT NULL CHECK (revision BETWEEN 2 AND 9007199254740991),
  change_id uuid NOT NULL,
  actor_id uuid NOT NULL REFERENCES jiwar.subjects(subject_id),
  actor_revision bigint NOT NULL CHECK (actor_revision BETWEEN 1 AND 9007199254740991),
  occurred_at_ms bigint NOT NULL CHECK (occurred_at_ms BETWEEN 0 AND 9007199254740991),
  operation text NOT NULL CHECK (operation IN ('change','move','withdraw')),
  reason text NOT NULL CHECK (reason IN ('coverage','rotation','leave','ended')),
  previous jsonb NOT NULL,
  resulting jsonb NOT NULL,
  CHECK (actor_id <> subject_id),
  CHECK (previous -> 'revision' IS NOT DISTINCT FROM to_jsonb(revision - 1)
    AND resulting -> 'revision' IS NOT DISTINCT FROM to_jsonb(revision)),
  PRIMARY KEY (org_id,property_id,department_id,subject_id,revision),
  FOREIGN KEY (org_id,property_id,department_id,subject_id)
    REFERENCES jiwar.staff_grants(org_id,property_id,department_id,subject_id)
);
ALTER TABLE jiwar.staff_grant_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.staff_grant_history FORCE ROW LEVEL SECURITY;
CREATE POLICY staff_history_append ON jiwar.staff_grant_history FOR INSERT TO jiwar_runtime
  WITH CHECK (
    current_setting('jiwar.stay_id',true) = ''
    AND current_setting('jiwar.department_id',true) = 'office'
    AND org_id = NULLIF(current_setting('jiwar.org_id',true),'')
    AND property_id = NULLIF(current_setting('jiwar.property_id',true),'')
    AND actor_id::text = current_setting('jiwar.subject_id',true)
    AND subject_id::text = current_setting('jiwar.roster_target',true)
    AND department_id IN (current_setting('jiwar.roster_source',true),current_setting('jiwar.roster_destination',true))
    AND EXISTS (
      SELECT 1 FROM jiwar.staff_grants g
      WHERE g.org_id = staff_grant_history.org_id AND g.property_id = staff_grant_history.property_id
        AND g.department_id = 'office' AND g.subject_id = actor_id AND g.revision = actor_revision
        AND g.active AND g.can_manage_staff
        AND g.valid_from_ms <= occurred_at_ms AND occurred_at_ms < g.valid_until_ms
        AND g.shift_from_ms <= occurred_at_ms AND occurred_at_ms < g.shift_until_ms
    )
  );
GRANT INSERT ON jiwar.staff_grant_history TO jiwar_runtime;
