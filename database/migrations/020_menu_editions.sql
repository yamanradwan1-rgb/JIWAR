-- Hotel-owned catalog. Each immutable publication includes every price,
-- option and availability flag. Only the small pointer changes on publish.
CREATE TABLE jiwar.menu_editions (
  org_id text NOT NULL, property_id text NOT NULL,
  venue_id text NOT NULL CHECK (venue_id ~ '^[a-z][a-z0-9_-]{0,47}$'),
  revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
  menu jsonb NOT NULL CHECK (jsonb_typeof(menu)='object'
    AND menu ?& ARRAY['venueId','currency','availability','categories']
    AND (menu->>'venueId') IS NOT DISTINCT FROM venue_id
    AND jsonb_typeof(menu->'categories')='array'),
  profile_revision bigint NOT NULL,
  editor_id uuid NOT NULL REFERENCES jiwar.subjects(subject_id),
  subject_version bigint NOT NULL CHECK (subject_version>0),
  membership_revision bigint NOT NULL CHECK (membership_revision>0),
  appointment_revision bigint NOT NULL CHECK (appointment_revision>0),
  checked_at_ms bigint NOT NULL CHECK (checked_at_ms>=0),
  PRIMARY KEY(org_id,property_id,venue_id,revision),
  FOREIGN KEY(org_id,property_id,profile_revision) REFERENCES jiwar.property_revisions
);
CREATE TABLE jiwar.menu_heads (
  org_id text NOT NULL, property_id text NOT NULL, venue_id text NOT NULL, revision bigint NOT NULL,
  PRIMARY KEY(org_id,property_id,venue_id),
  FOREIGN KEY(org_id,property_id,venue_id,revision) REFERENCES jiwar.menu_editions
);
ALTER TABLE jiwar.menu_editions ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.menu_editions FORCE ROW LEVEL SECURITY;
ALTER TABLE jiwar.menu_heads ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.menu_heads FORCE ROW LEVEL SECURITY;

-- A server-bound editor and an admitted stay are different audiences.
-- None of the application logins receive direct menu table privileges.
CREATE FUNCTION jiwar.menu_staff_scope(o text,p text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
  SELECT o=nullif(current_setting('jiwar.org_id',true),'')
    AND p=nullif(current_setting('jiwar.property_id',true),'')
    AND current_setting('jiwar.department_id',true)='food-beverage'
    AND current_setting('jiwar.stay_id',true)=''
    AND current_setting('jiwar.target_id',true)=''
    AND nullif(current_setting('jiwar.subject_id',true),'') IS NOT NULL
$$;
CREATE FUNCTION jiwar.menu_read_scope(o text,p text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
  SELECT jiwar.menu_staff_scope(o,p) OR (
    o=nullif(current_setting('jiwar.visit_org',true),'')
    AND p=nullif(current_setting('jiwar.visit_property',true),'')
    AND current_setting('jiwar.department_id',true)=''
    AND nullif(current_setting('jiwar.stay_id',true),'') IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION jiwar.menu_staff_scope(text,text),jiwar.menu_read_scope(text,text) FROM PUBLIC;

CREATE POLICY menu_head_read ON jiwar.menu_heads FOR SELECT TO jiwar_owner
  USING (jiwar.menu_read_scope(org_id,property_id));
CREATE POLICY menu_head_insert ON jiwar.menu_heads FOR INSERT TO jiwar_owner
  WITH CHECK (jiwar.menu_staff_scope(org_id,property_id));
CREATE POLICY menu_head_publish ON jiwar.menu_heads FOR UPDATE TO jiwar_owner
  USING (jiwar.menu_staff_scope(org_id,property_id))
  WITH CHECK (jiwar.menu_staff_scope(org_id,property_id));
CREATE POLICY menu_edition_read ON jiwar.menu_editions FOR SELECT TO jiwar_owner
  USING (jiwar.menu_read_scope(org_id,property_id));
CREATE POLICY menu_edition_append ON jiwar.menu_editions FOR INSERT TO jiwar_owner
  WITH CHECK (jiwar.menu_staff_scope(org_id,property_id)
    AND editor_id::text=current_setting('jiwar.subject_id',true));
CREATE POLICY menu_clock ON jiwar.properties FOR SELECT TO jiwar_owner
  USING (jiwar.menu_read_scope(org_id,property_id));
CREATE POLICY menu_profile_pointer ON jiwar.property_publications FOR SELECT TO jiwar_owner
  USING (jiwar.menu_staff_scope(org_id,property_id));
CREATE POLICY menu_profile_current ON jiwar.property_revisions FOR SELECT TO jiwar_owner
  USING (jiwar.menu_staff_scope(org_id,property_id) AND EXISTS (
    SELECT 1 FROM jiwar.property_publications e
    WHERE (e.org_id,e.property_id,e.revision)=
          (property_revisions.org_id,property_revisions.property_id,property_revisions.revision)));
CREATE POLICY menu_editor_membership ON jiwar.staff_grants FOR SELECT TO jiwar_owner
  USING (jiwar.menu_staff_scope(org_id,property_id) AND department_id='food-beverage'
    AND subject_id::text=current_setting('jiwar.subject_id',true));

-- The enclosing 019 operation locks the membership, subject and appointment
-- and verifies the session and recent proof again after the menu wait.
CREATE FUNCTION jiwar.current_menu_editor()
RETURNS TABLE(editor_id uuid,subject_version bigint,membership_revision bigint,appointment_revision bigint)
LANGUAGE sql SET search_path=pg_catalog AS $$
  SELECT a.subject_id,a.subject_version,a.membership_revision,a.appointment_revision
  FROM jiwar.lock_menu_editor() a
  JOIN jiwar.staff_grants g USING(org_id,property_id,department_id,subject_id)
  CROSS JOIN (SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS t) clock
  WHERE g.active AND g.revision=a.membership_revision
    AND jiwar.menu_staff_scope(a.org_id,a.property_id)
    AND greatest(a.valid_from_ms,g.valid_from_ms,g.shift_from_ms)<=clock.t
    AND clock.t<least(a.valid_until_ms,g.valid_until_ms,g.shift_until_ms)
$$;
REVOKE ALL ON FUNCTION jiwar.current_menu_editor() FROM PUBLIC;

-- NULL means the directory. Read the current pointer first, never fall back
-- to an older revision because the newest one is hidden or currency changed.
CREATE FUNCTION jiwar.read_inhouse_menus(requested text)
RETURNS TABLE(profile_revision bigint,currency text,zone_name text,editions jsonb,coverage_until bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  o text:=current_setting('jiwar.org_id',true);
  p text:=current_setting('jiwar.property_id',true);
  editor boolean:=coalesce(jiwar.menu_staff_scope(o,p),false);
BEGIN
  IF editor THEN
    PERFORM 1 FROM jiwar.current_menu_editor();
    IF NOT FOUND THEN RETURN; END IF;
    SELECT r.revision,r.profile->>'currency' INTO profile_revision,currency
      FROM jiwar.property_pages r WHERE r.org_id=o AND r.property_id=p;
  ELSE
    SELECT h.revision,h.profile->>'currency' INTO profile_revision,currency FROM jiwar.read_guest_home() h;
    IF NOT FOUND THEN RETURN; END IF;
  END IF;
  IF profile_revision IS NULL THEN RETURN NEXT; RETURN; END IF;
  SELECT timezone INTO zone_name FROM jiwar.properties q WHERE q.org_id=o AND q.property_id=p;
  SELECT coalesce(jsonb_agg(jsonb_build_object('revision',e.revision,
      'menu', CASE WHEN requested IS NULL THEN e.menu || '{"categories":[],"image":null}'::jsonb ELSE e.menu END)
      ORDER BY h.venue_id COLLATE "C"),'[]'::jsonb) INTO editions
    FROM jiwar.menu_heads h
    -- Probe the exact published revision once per head. Without a correlated
    -- lookup, a cold plan can repeatedly scan the entire publication history.
    CROSS JOIN LATERAL (
      SELECT d.revision,d.menu FROM jiwar.menu_editions d
      WHERE (d.org_id,d.property_id,d.venue_id,d.revision)=
            (h.org_id,h.property_id,h.venue_id,h.revision)
      LIMIT 1
    ) e
    WHERE h.org_id=o AND h.property_id=p AND (requested IS NULL OR h.venue_id=requested)
      AND (editor OR (e.menu->>'availability'<>'hidden' AND e.menu->>'currency'=currency));
  coverage_until:=0;
  IF NOT editor AND jsonb_array_length(editions)>0 THEN
    coverage_until:=jiwar.service_coverage('food-beverage');
  END IF;
  RETURN NEXT;
END $$;

-- The trusted application takes shared property lock 6201 and exclusive
-- per-property menu lock 6420 before the final grant check. Reconfirm the
-- effective profile, appointment and exact old pointer on this operation.
CREATE FUNCTION jiwar.append_inhouse_menu(expected bigint,profile_id bigint,content jsonb,checked_ms bigint)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  o text:=current_setting('jiwar.org_id',true);
  p text:=current_setting('jiwar.property_id',true);
  venue text:=content->>'venueId';
  person record;
  prior bigint;
  result bigint;
BEGIN
  SELECT * INTO person FROM jiwar.current_menu_editor();
  IF NOT FOUND OR expected IS NULL OR expected NOT BETWEEN 0 AND 9007199254740990 THEN RETURN NULL; END IF;
  PERFORM 1 FROM jiwar.property_pages r WHERE r.org_id=o AND r.property_id=p
    AND r.revision=profile_id AND r.profile->>'currency'=content->>'currency';
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT h.revision INTO prior FROM jiwar.menu_heads h
    WHERE h.org_id=o AND h.property_id=p AND h.venue_id=venue;
  IF coalesce(prior,0)<>expected THEN RETURN NULL; END IF;
  IF prior IS NULL AND (SELECT count(*) FROM jiwar.menu_heads WHERE org_id=o AND property_id=p)>=24
    THEN RETURN NULL; END IF;
  result:=expected+1;
  INSERT INTO jiwar.menu_editions VALUES (o,p,venue,result,content,profile_id,person.editor_id,
    person.subject_version,person.membership_revision,person.appointment_revision,checked_ms);
  INSERT INTO jiwar.menu_heads AS h VALUES (o,p,venue,result)
    ON CONFLICT (org_id,property_id,venue_id) DO UPDATE SET revision=excluded.revision
    WHERE h.revision=expected;
  IF NOT FOUND THEN RAISE EXCEPTION 'Menu pointer changed'; END IF;
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION jiwar.read_inhouse_menus(text),
  jiwar.append_inhouse_menu(bigint,bigint,jsonb,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.read_inhouse_menus(text),
  jiwar.append_inhouse_menu(bigint,bigint,jsonb,bigint) TO jiwar_runtime;
