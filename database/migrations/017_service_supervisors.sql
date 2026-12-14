-- Optional, explicitly provisioned department responsibility. Do not infer
-- it from queue duties or office editing. No appointments are seeded.
CREATE TABLE jiwar.service_supervisors (
  org_id text NOT NULL,
  property_id text NOT NULL,
  department_id text NOT NULL CHECK (department_id IN ('housekeeping','reception','maintenance','food-beverage')),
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

-- Retain the key through withdrawal. A stale appointment cannot become
-- current merely by deleting it, moving it or reusing an earlier revision.
-- Never FK to the mutable version columns: withdrawal must remain possible.
-- A current generation is never guessed by a provisioning job. The trigger
-- runs with the trusted provisioner's own rights; withdrawal also works after
-- the underlying grant or subject has ceased to exist as an active assignment.
CREATE FUNCTION jiwar.require_current_appointment() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
  IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND (
    NEW.appointment_revision<=OLD.appointment_revision
    OR (NEW.org_id,NEW.property_id,NEW.department_id,NEW.subject_id)
       IS DISTINCT FROM (OLD.org_id,OLD.property_id,OLD.department_id,OLD.subject_id)
  )) THEN
    RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='A new revision on the same appointment is required';
  END IF;
  IF NEW.active THEN
    PERFORM 1 FROM jiwar.staff_grants g JOIN jiwar.subjects s ON s.subject_id=g.subject_id
      WHERE g.org_id=NEW.org_id AND g.property_id=NEW.property_id
        AND g.department_id=NEW.department_id AND g.subject_id=NEW.subject_id
        AND s.kind='staff' AND s.active AND s.version=NEW.subject_version
        AND g.active AND g.revision=NEW.membership_revision
      FOR SHARE OF s,g;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='A current staff appointment is required';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION jiwar.require_current_appointment() FROM PUBLIC;
CREATE TRIGGER service_appointment_revision BEFORE INSERT OR DELETE OR UPDATE ON jiwar.service_supervisors
  FOR EACH ROW EXECUTE FUNCTION jiwar.require_current_appointment();

ALTER TABLE jiwar.service_supervisors ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_supervisors FORCE ROW LEVEL SECURITY;
-- FOR SHARE needs the update policy; no application login gets table grants.
CREATE POLICY supervisor_actor_lock ON jiwar.service_supervisors FOR ALL TO jiwar_owner
  USING (
    current_setting('jiwar.stay_id',true)=''
    AND current_setting('jiwar.target_id',true)=''
    AND org_id=nullif(current_setting('jiwar.org_id',true),'')
    AND property_id=nullif(current_setting('jiwar.property_id',true),'')
    AND department_id=nullif(current_setting('jiwar.department_id',true),'')
    AND subject_id::text=nullif(current_setting('jiwar.subject_id',true),'')
  ) WITH CHECK(false);

-- One actor in the already-selected staff transaction. Session, MFA, duty,
-- membership revision and validity intervals are independently checked by
-- withStaffGrant at the DB clock before and after the resource lock.
CREATE FUNCTION jiwar.lock_service_supervisor()
RETURNS TABLE (
  org_id text,property_id text,department_id text,subject_id uuid,
  subject_version bigint,membership_revision bigint,appointment_revision bigint,
  valid_from_ms bigint,valid_until_ms bigint
)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT a.org_id,a.property_id,a.department_id,a.subject_id,
         a.subject_version,a.membership_revision,a.appointment_revision,a.valid_from_ms,a.valid_until_ms
  FROM jiwar.service_supervisors a
    JOIN jiwar.subjects s ON s.subject_id=a.subject_id AND s.version=a.subject_version
  WHERE a.active AND s.kind='staff' AND s.active
    AND a.org_id=nullif(current_setting('jiwar.org_id',true),'')
    AND a.property_id=nullif(current_setting('jiwar.property_id',true),'')
    AND a.department_id=nullif(current_setting('jiwar.department_id',true),'')
    AND a.subject_id::text=nullif(current_setting('jiwar.subject_id',true),'')
  FOR SHARE OF a,s
$$;
REVOKE ALL ON FUNCTION jiwar.lock_service_supervisor() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.lock_service_supervisor() TO jiwar_runtime;
