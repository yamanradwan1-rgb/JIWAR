-- F&B menu editing is an explicit appointment, not a consequence of
-- receiving orders, managing the property or supervising a service.
-- There are no seed appointments or application provisioning privileges.
CREATE TABLE jiwar.menu_editors (
  org_id text NOT NULL,
  property_id text NOT NULL,
  department_id text NOT NULL CHECK (department_id='food-beverage'),
  subject_id uuid NOT NULL,
  subject_version bigint NOT NULL CHECK (subject_version BETWEEN 1 AND 9007199254740991),
  membership_revision bigint NOT NULL CHECK (membership_revision BETWEEN 1 AND 9007199254740991),
  appointment_revision bigint NOT NULL CHECK (appointment_revision BETWEEN 1 AND 9007199254740991),
  active boolean NOT NULL DEFAULT false,
  valid_from_ms bigint NOT NULL CHECK (valid_from_ms BETWEEN 0 AND 9007199254740991),
  valid_until_ms bigint NOT NULL CHECK (valid_until_ms BETWEEN 0 AND 9007199254740991),
  CHECK (valid_from_ms<valid_until_ms),
  PRIMARY KEY(org_id,property_id,department_id,subject_id),
  FOREIGN KEY(org_id,property_id,department_id,subject_id) REFERENCES jiwar.staff_grants
);

-- Use the existing generation and revision checks. A membership change
-- must not resurrect an old appointment, even for the same person and role.
CREATE TRIGGER menu_editor_revision BEFORE INSERT OR DELETE OR UPDATE ON jiwar.menu_editors
  FOR EACH ROW EXECUTE FUNCTION jiwar.require_current_appointment();

ALTER TABLE jiwar.menu_editors ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.menu_editors FORCE ROW LEVEL SECURITY;
CREATE POLICY menu_editor_actor_lock ON jiwar.menu_editors FOR ALL TO jiwar_owner
  USING (
    current_setting('jiwar.stay_id',true)=''
    AND current_setting('jiwar.target_id',true)=''
    AND org_id=nullif(current_setting('jiwar.org_id',true),'')
    AND property_id=nullif(current_setting('jiwar.property_id',true),'')
    AND department_id=nullif(current_setting('jiwar.department_id',true),'')
    AND subject_id::text=nullif(current_setting('jiwar.subject_id',true),'')
  ) WITH CHECK(false);

-- An internal lookup, not a grant. withStaffGrant also holds the current
-- membership and rechecks its revision, duty, session, MFA and appointment
-- validity on both sides of the protected resource wait.
CREATE FUNCTION jiwar.lock_menu_editor()
RETURNS TABLE (
  org_id text,property_id text,department_id text,subject_id uuid,
  subject_version bigint,membership_revision bigint,appointment_revision bigint,
  valid_from_ms bigint,valid_until_ms bigint
)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT a.org_id,a.property_id,a.department_id,a.subject_id,
         a.subject_version,a.membership_revision,a.appointment_revision,a.valid_from_ms,a.valid_until_ms
  FROM jiwar.menu_editors a
    JOIN jiwar.subjects s ON s.subject_id=a.subject_id AND s.version=a.subject_version
  WHERE a.active AND s.kind='staff' AND s.active
    AND a.org_id=nullif(current_setting('jiwar.org_id',true),'')
    AND a.property_id=nullif(current_setting('jiwar.property_id',true),'')
    AND a.department_id='food-beverage' AND current_setting('jiwar.department_id',true)=a.department_id
    AND a.subject_id::text=nullif(current_setting('jiwar.subject_id',true),'')
  FOR SHARE OF a,s
$$;
REVOKE ALL ON FUNCTION jiwar.lock_menu_editor() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.lock_menu_editor() TO jiwar_runtime;
