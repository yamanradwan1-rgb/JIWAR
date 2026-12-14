-- A publication replaces exactly one service. Old prices, copy and approval
-- data survive for reconciliation; there is no delete, charge or payment.
CREATE TABLE jiwar.service_editions (
  org_id text NOT NULL,
  property_id text NOT NULL,
  service_id text NOT NULL CHECK (service_id IN
    ('towels','cleaning','amenities','reception','maintenance','room-service')),
  revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
  item jsonb NOT NULL CHECK (jsonb_typeof(item)='object'
    AND item ? 'serviceId' AND item->>'serviceId'=service_id),
  actor_id uuid NOT NULL REFERENCES jiwar.subjects(subject_id),
  grant_revision bigint NOT NULL CHECK (grant_revision>0),
  approved_at_ms bigint NOT NULL,
  PRIMARY KEY (org_id,property_id,service_id,revision),
  FOREIGN KEY (org_id,property_id) REFERENCES jiwar.properties(org_id,property_id)
);
ALTER TABLE jiwar.service_editions ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_editions FORCE ROW LEVEL SECURITY;
CREATE POLICY service_office_read ON jiwar.service_editions FOR SELECT TO jiwar_runtime
  USING (org_id=current_setting('jiwar.org_id',true)
    AND property_id=current_setting('jiwar.property_id',true)
    AND current_setting('jiwar.department_id',true)='office'
    AND current_setting('jiwar.stay_id',true)=''
    AND nullif(current_setting('jiwar.subject_id',true),'') IS NOT NULL);
CREATE POLICY service_office_append ON jiwar.service_editions FOR INSERT TO jiwar_runtime
  WITH CHECK (org_id=current_setting('jiwar.org_id',true)
    AND property_id=current_setting('jiwar.property_id',true)
    AND current_setting('jiwar.department_id',true)='office'
    AND current_setting('jiwar.stay_id',true)=''
    AND actor_id::text=current_setting('jiwar.subject_id',true));
GRANT SELECT,INSERT ON jiwar.service_editions TO jiwar_runtime;

-- The guest cannot query editions or any employee details directly. The
-- only guest read is scoped by 008+009 and returns an aggregate of coverage.
CREATE POLICY guest_service_read ON jiwar.service_editions FOR SELECT TO jiwar_owner
  USING (org_id=current_setting('jiwar.visit_org',true)
    AND property_id=current_setting('jiwar.visit_property',true));
CREATE POLICY guest_duty_lock ON jiwar.staff_grants FOR ALL TO jiwar_owner
  USING (org_id=current_setting('jiwar.visit_org',true)
    AND property_id=current_setting('jiwar.visit_property',true)
    AND department_id IN ('housekeeping','reception','maintenance','food-beverage')
    AND active) WITH CHECK(false);

-- Missing any of dispatch, acceptance or fulfillment prevents new work.
-- Hold a current witness per permission and return only the shared cutoff.
-- The caller checks that cutoff and the stay again after all waits.
CREATE FUNCTION jiwar.service_coverage(dept text)
RETURNS bigint LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE
  duty text;
  t bigint;
  cutoff bigint := 9007199254740991;
  horizon bigint;
BEGIN
  FOREACH duty IN ARRAY ARRAY['assign','accept','fulfill'] LOOP
    t:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
    SELECT least(g.valid_until_ms,g.shift_until_ms) INTO horizon
    FROM jiwar.staff_grants g JOIN jiwar.subjects s USING(subject_id)
    WHERE g.org_id=current_setting('jiwar.visit_org',true)
      AND g.property_id=current_setting('jiwar.visit_property',true)
      AND g.department_id=dept AND g.active AND s.active AND s.kind='staff'
      AND g.valid_from_ms<=t AND t<g.valid_until_ms
      AND g.shift_from_ms<=t AND t<g.shift_until_ms
      AND CASE duty WHEN 'assign' THEN g.can_assign WHEN 'accept' THEN g.can_accept ELSE g.can_fulfill END
    ORDER BY least(g.valid_until_ms,g.shift_until_ms) DESC,g.subject_id
    LIMIT 1 FOR SHARE OF g,s;
    IF NOT FOUND THEN RETURN 0; END IF;
    cutoff:=least(cutoff,horizon);
  END LOOP;
  RETURN cutoff;
END $$;
REVOKE ALL ON FUNCTION jiwar.service_coverage(text) FROM PUBLIC;

CREATE FUNCTION jiwar.read_service_catalog()
RETURNS TABLE(room_label text,property_revision bigint,currency text,editions jsonb,coverage jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  home record;
BEGIN
  SELECT * INTO home FROM jiwar.read_guest_home();
  IF NOT FOUND THEN RETURN; END IF;
  room_label:=home.label;
  property_revision:=home.revision;
  currency:=home.profile->>'currency';
  IF property_revision IS NULL THEN RETURN NEXT; RETURN; END IF;
  -- Select the latest first. A newly hidden item must not resurrect an
  -- older listed edition. No historical staff identifiers leave this function.
  SELECT coalesce(jsonb_agg(jsonb_build_object('revision',e.revision,'item',e.item)
      ORDER BY e.service_id),'[]'::jsonb) INTO editions
  FROM (
    SELECT DISTINCT ON (s.service_id) s.service_id,s.revision,s.item
    FROM jiwar.service_editions s
    WHERE s.org_id=current_setting('jiwar.visit_org',true)
      AND s.property_id=current_setting('jiwar.visit_property',true)
    ORDER BY s.service_id,s.revision DESC
  ) e WHERE e.item->>'availability'<>'hidden' AND e.item->>'currency'=currency;
  coverage:='{}'::jsonb;
  IF jsonb_array_length(editions)>0 THEN
    SELECT jsonb_object_agg(d,jiwar.service_coverage(d)) INTO coverage
    FROM unnest(ARRAY['food-beverage','housekeeping','maintenance','reception']) d;
  END IF;
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION jiwar.read_service_catalog() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.read_service_catalog() TO jiwar_runtime;
