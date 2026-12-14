-- A verified guest may see the public profile currently pointed to by
-- publication, not the newest authoring revision or anyone's private stay.
-- Preserve the existing security-invoker property view and runtime policies.
CREATE POLICY current_guest_publication ON jiwar.property_publications FOR SELECT TO jiwar_owner
  USING (org_id=current_setting('jiwar.visit_org',true)
    AND property_id=current_setting('jiwar.visit_property',true));
CREATE POLICY current_guest_revision ON jiwar.property_revisions FOR SELECT TO jiwar_owner
  USING (org_id=current_setting('jiwar.visit_org',true)
    AND property_id=current_setting('jiwar.visit_property',true)
    AND EXISTS (
      SELECT 1 FROM jiwar.property_publications p
      WHERE p.org_id=property_revisions.org_id AND p.property_id=property_revisions.property_id
        AND p.revision=property_revisions.revision
    ));

-- Run only within a bound guest transaction. Use 008's current admission
-- function, not a caller-supplied property, room, subject or eligible flag.
CREATE FUNCTION jiwar.read_guest_home()
RETURNS TABLE(label text,locator uuid,revision bigint,profile jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  digest text := current_setting('jiwar.guest_session',true);
  live record;
BEGIN
  IF digest IS NULL OR digest !~ '^[a-f0-9]{64}$' THEN RETURN; END IF;
  SELECT * INTO live FROM jiwar.lock_guest_access(decode(digest,'hex'));
  IF NOT FOUND OR live.org_id IS DISTINCT FROM current_setting('jiwar.org_id',true)
    OR live.property_id IS DISTINCT FROM current_setting('jiwar.property_id',true)
    OR live.stay_id::text IS DISTINCT FROM current_setting('jiwar.stay_id',true)
    OR live.subject_id::text IS DISTINCT FROM current_setting('jiwar.subject_id',true)
    OR current_setting('jiwar.department_id',true) IS DISTINCT FROM '' THEN RETURN; END IF;
  RETURN QUERY SELECT r.label,r.locator,p.revision,p.profile
    FROM jiwar.rooms r
    LEFT JOIN jiwar.property_pages p ON p.org_id=r.org_id AND p.property_id=r.property_id
    WHERE r.org_id=live.org_id AND r.property_id=live.property_id AND r.room_id=live.room_id;
END $$;
REVOKE ALL ON FUNCTION jiwar.read_guest_home() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.read_guest_home() TO jiwar_runtime;
