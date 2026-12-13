-- A current, property-local assignment; neither the session nor the browser supplies permissions.
CREATE TABLE jiwar.staff_grants (
  org_id text NOT NULL,
  property_id text NOT NULL,
  department_id text NOT NULL CHECK (btrim(department_id) <> ''),
  subject_id uuid NOT NULL REFERENCES jiwar.subjects(subject_id),
  revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
  active boolean NOT NULL DEFAULT false,
  valid_from_ms bigint NOT NULL CHECK (valid_from_ms BETWEEN 0 AND 9007199254740991),
  valid_until_ms bigint NOT NULL CHECK (valid_until_ms BETWEEN 0 AND 9007199254740991),
  shift_from_ms bigint NOT NULL CHECK (shift_from_ms BETWEEN 0 AND 9007199254740991),
  shift_until_ms bigint NOT NULL CHECK (shift_until_ms BETWEEN 0 AND 9007199254740991),
  can_assign boolean NOT NULL DEFAULT false,
  can_accept boolean NOT NULL DEFAULT false,
  can_fulfill boolean NOT NULL DEFAULT false,
  can_manage_property boolean NOT NULL DEFAULT false,
  can_manage_stays boolean NOT NULL DEFAULT false,
  CHECK (valid_from_ms < valid_until_ms AND shift_from_ms < shift_until_ms),
  PRIMARY KEY (org_id, property_id, department_id, subject_id),
  FOREIGN KEY (org_id, property_id) REFERENCES jiwar.properties(org_id, property_id)
);

ALTER TABLE jiwar.staff_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.staff_grants FORCE ROW LEVEL SECURITY;

-- FOR SHARE requires UPDATE privileges and applicable policy. WITH CHECK
-- false permits scoped locks while refusing every attempted row change.
CREATE POLICY staff_grant_lock ON jiwar.staff_grants FOR ALL TO jiwar_runtime
  USING (
    current_setting('jiwar.stay_id', true) = ''
    AND NULLIF(current_setting('jiwar.subject_id', true), '') IS NOT NULL
    AND org_id = NULLIF(current_setting('jiwar.org_id', true), '')
    AND property_id = NULLIF(current_setting('jiwar.property_id', true), '')
    AND department_id = NULLIF(current_setting('jiwar.department_id', true), '')
    AND subject_id::text IN (
      current_setting('jiwar.subject_id', true), NULLIF(current_setting('jiwar.target_id', true), '')
    )
  ) WITH CHECK (false);

GRANT SELECT, UPDATE (revision) ON jiwar.staff_grants TO jiwar_runtime;
