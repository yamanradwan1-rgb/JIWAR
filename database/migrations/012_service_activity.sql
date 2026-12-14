-- Version 1 is the unmodified guest submission in 002. Later versions are
-- append-only, not rewrites of the original receipt, note or price.
CREATE TABLE jiwar.service_task_events (
  org_id text NOT NULL,
  property_id text NOT NULL,
  reference uuid NOT NULL,
  department_id text NOT NULL,
  version bigint NOT NULL CHECK (version BETWEEN 2 AND 9007199254740991),
  event_id uuid NOT NULL,
  operation_id uuid NOT NULL,
  command_hash bytea NOT NULL CHECK (octet_length(command_hash)=32),
  actor_id uuid NOT NULL REFERENCES jiwar.subjects(subject_id),
  actor_revision bigint NOT NULL CHECK (actor_revision BETWEEN 1 AND 9007199254740991),
  command text NOT NULL CHECK (command IN ('assign','accept','start','complete')),
  state text NOT NULL CHECK (state IN ('new','accepted','in_progress','completed')),
  previous_assignee uuid REFERENCES jiwar.subjects(subject_id),
  assigned_to uuid REFERENCES jiwar.subjects(subject_id),
  assignment_revision bigint CHECK (assignment_revision BETWEEN 1 AND 9007199254740991),
  reason text CHECK (reason IN ('coverage','rotation','leave','correction')),
  first_accepted_at_ms bigint,
  created_at_ms bigint NOT NULL CHECK (created_at_ms BETWEEN 0 AND 9007199254740991),
  PRIMARY KEY (org_id,property_id,reference,version),
  UNIQUE (org_id,property_id,event_id),
  UNIQUE (org_id,property_id,actor_id,operation_id),
  FOREIGN KEY (org_id,property_id,reference)
    REFERENCES jiwar.service_destinations(org_id,property_id,reference),
  CHECK ((assigned_to IS NULL)=(assignment_revision IS NULL)),
  CHECK ((state='new')=(first_accepted_at_ms IS NULL)),
  CHECK (first_accepted_at_ms BETWEEN 0 AND created_at_ms),
  CHECK ((command='assign' AND assigned_to IS NOT NULL AND state IN ('new','accepted')
           AND assigned_to IS DISTINCT FROM previous_assignee
           AND (previous_assignee IS NULL OR reason IS NOT NULL))
      OR (command<>'assign' AND reason IS NULL AND previous_assignee IS NOT DISTINCT FROM assigned_to
          AND ((command='accept' AND state='accepted' AND first_accepted_at_ms=created_at_ms)
           OR (assigned_to IS NOT NULL AND actor_id=assigned_to AND actor_revision=assignment_revision AND
             ((command='start' AND state='in_progress') OR (command='complete' AND state='completed'))))))
);
CREATE TABLE jiwar.service_task_outbox (
  org_id text NOT NULL,
  property_id text NOT NULL,
  event_id uuid NOT NULL,
  ready_at_ms bigint NOT NULL,
  PRIMARY KEY (org_id,property_id,event_id),
  FOREIGN KEY (org_id,property_id,event_id) REFERENCES jiwar.service_task_events(org_id,property_id,event_id)
);
CREATE INDEX service_department_order ON jiwar.service_requests
  (org_id,property_id,department_id,created_at_ms DESC,reference DESC);
ALTER TABLE jiwar.service_task_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_task_events FORCE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_task_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_task_outbox FORCE ROW LEVEL SECURITY;

-- Transaction-local values established by withStaffGrant only. Separate
-- guest path returns a public timeline, not raw staff events.
CREATE FUNCTION jiwar.service_duty_scope(org text,hotel text,dept text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
  SELECT org=current_setting('jiwar.org_id',true) AND hotel=current_setting('jiwar.property_id',true)
    AND dept=current_setting('jiwar.department_id',true)
    AND dept IN ('housekeeping','maintenance','reception','food-beverage')
    AND current_setting('jiwar.stay_id',true)=''
    AND nullif(current_setting('jiwar.subject_id',true),'') IS NOT NULL
$$;
REVOKE ALL ON FUNCTION jiwar.service_duty_scope(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.service_duty_scope(text,text,text) TO jiwar_runtime;
CREATE POLICY duty_event ON jiwar.service_task_events FOR INSERT TO jiwar_runtime
  WITH CHECK (jiwar.service_duty_scope(org_id,property_id,department_id)
    AND actor_id::text=current_setting('jiwar.subject_id',true));
CREATE POLICY duty_receipt ON jiwar.service_task_events FOR SELECT TO jiwar_runtime
  USING (org_id=current_setting('jiwar.org_id',true) AND property_id=current_setting('jiwar.property_id',true)
    AND current_setting('jiwar.stay_id',true)='' AND actor_id::text=current_setting('jiwar.subject_id',true));
CREATE POLICY duty_job ON jiwar.service_task_outbox FOR INSERT TO jiwar_runtime
  WITH CHECK (EXISTS (SELECT FROM jiwar.service_task_events e
    WHERE e.org_id=service_task_outbox.org_id AND e.property_id=service_task_outbox.property_id
      AND e.event_id=service_task_outbox.event_id AND e.created_at_ms=service_task_outbox.ready_at_ms
      AND jiwar.service_duty_scope(e.org_id,e.property_id,e.department_id)));
GRANT INSERT ON jiwar.service_task_events,jiwar.service_task_outbox TO jiwar_runtime;
GRANT SELECT (org_id,property_id,department_id,reference,version,state,operation_id,command_hash,event_id,created_at_ms)
  ON jiwar.service_task_events TO jiwar_runtime;

-- These are owner-only projection privileges. No permission to browse
-- guests, rooms or other employees is added to the runtime role.
CREATE POLICY task_staff_lock ON jiwar.staff_grants FOR ALL TO jiwar_owner
  USING (jiwar.service_duty_scope(org_id,property_id,department_id)) WITH CHECK(false);
CREATE POLICY task_stay_lock ON jiwar.stays FOR ALL TO jiwar_owner
  USING (jiwar.service_duty_scope(org_id,property_id,current_setting('jiwar.department_id',true))) WITH CHECK(false);
CREATE POLICY task_room_lock ON jiwar.rooms FOR ALL TO jiwar_owner
  USING (jiwar.service_duty_scope(org_id,property_id,current_setting('jiwar.department_id',true))) WITH CHECK(false);
CREATE POLICY task_source ON jiwar.service_requests FOR SELECT TO jiwar_owner
  USING (jiwar.service_duty_scope(org_id,property_id,department_id)
    OR (org_id=current_setting('jiwar.visit_org',true) AND property_id=current_setting('jiwar.visit_property',true)
      AND stay_id=current_setting('jiwar.visit_stay',true) AND subject_id=current_setting('jiwar.subject_id',true)));
CREATE POLICY task_origin ON jiwar.service_history FOR SELECT TO jiwar_owner
  USING (jiwar.service_duty_scope(org_id,property_id,department_id)
    OR (org_id=current_setting('jiwar.visit_org',true) AND property_id=current_setting('jiwar.visit_property',true)
      AND stay_id=current_setting('jiwar.visit_stay',true) AND subject_id=current_setting('jiwar.subject_id',true)));
CREATE POLICY task_destination ON jiwar.service_destinations FOR SELECT TO jiwar_owner
  USING (EXISTS (SELECT FROM jiwar.service_requests q WHERE q.org_id=service_destinations.org_id
    AND q.property_id=service_destinations.property_id AND q.reference=service_destinations.reference));
CREATE POLICY task_state ON jiwar.service_task_events FOR SELECT TO jiwar_owner
  USING (jiwar.service_duty_scope(org_id,property_id,department_id)
    OR EXISTS (SELECT FROM jiwar.service_requests q WHERE q.org_id=service_task_events.org_id
      AND q.property_id=service_task_events.property_id AND q.reference=service_task_events.reference));

-- No directory: one authorized dispatcher gets only active on-duty choices
-- in this department. The caller checks expiration again after every wait.
CREATE FUNCTION jiwar.service_candidates(after_id uuid,take integer)
RETURNS TABLE(target uuid,revision bigint,until_ms bigint)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT g.subject_id,g.revision,least(g.valid_until_ms,g.shift_until_ms)
  FROM jiwar.staff_grants g JOIN jiwar.subjects s USING(subject_id)
  WHERE jiwar.service_duty_scope(g.org_id,g.property_id,g.department_id)
    AND g.active AND g.can_fulfill AND s.kind='staff' AND s.active
    AND (after_id IS NULL OR g.subject_id>after_id) AND take BETWEEN 1 AND 51
    AND greatest(g.valid_from_ms,g.shift_from_ms)<=floor(extract(epoch FROM statement_timestamp())*1000)
    AND least(g.valid_until_ms,g.shift_until_ms)>floor(extract(epoch FROM statement_timestamp())*1000)
    AND EXISTS (SELECT FROM jiwar.staff_grants a WHERE a.org_id=g.org_id AND a.property_id=g.property_id
        AND a.department_id=g.department_id AND a.subject_id::text=current_setting('jiwar.subject_id',true)
        AND a.active AND a.can_assign)
  ORDER BY g.subject_id LIMIT least(take,51) FOR SHARE OF g,s
$$;
REVOKE ALL ON FUNCTION jiwar.service_candidates(uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.service_candidates(uuid,integer) TO jiwar_runtime;

-- Resolve the assigned person's current shift under a shared lock. A grant
-- revision change does not silently revive an older assignment.
CREATE FUNCTION jiwar.assignee_cutoff(person uuid,rev bigint)
RETURNS bigint LANGUAGE sql SET search_path=pg_catalog AS $$
  SELECT least(g.valid_until_ms,g.shift_until_ms)
  FROM jiwar.staff_grants g JOIN jiwar.subjects s USING(subject_id)
  WHERE jiwar.service_duty_scope(g.org_id,g.property_id,g.department_id)
    AND g.subject_id=person AND g.revision=rev AND g.active AND g.can_fulfill
    AND s.kind='staff' AND s.active
    AND greatest(g.valid_from_ms,g.shift_from_ms)<=floor(extract(epoch FROM statement_timestamp())*1000)
  FOR SHARE OF g,s
$$;
REVOKE ALL ON FUNCTION jiwar.assignee_cutoff(uuid,bigint) FROM PUBLIC;

CREATE FUNCTION jiwar.department_tasks(
  wanted uuid,filter_state text,before_ms bigint,before_id uuid,take integer
) RETURNS TABLE(
  reference uuid,created_at_ms bigint,quantity bigint,note text,title_en text,title_ar text,room_label text,
  stay_active boolean,starts_at_ms bigint,ends_at_ms bigint,version bigint,state text,
  assigned_to uuid,assignment_revision bigint,first_accepted_at_ms bigint,assignee_until_ms bigint,
  last_at_ms bigint
) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT q.reference,q.created_at_ms,q.quantity,q.note,d.title_en,d.title_ar,d.room_label,
    h.event_id IS NOT NULL AND s.state='active' AND s.room_id=d.room_id AND s.occupancy=d.occupancy AND r.label=d.room_label,
    s.starts_at_ms,s.ends_at_ms,coalesce(e.version,1),coalesce(e.state,'new'),
    e.assigned_to,e.assignment_revision,e.first_accepted_at_ms,
    jiwar.assignee_cutoff(e.assigned_to,e.assignment_revision),coalesce(e.created_at_ms,q.created_at_ms)
  FROM jiwar.service_requests q
  JOIN jiwar.service_destinations d USING(org_id,property_id,reference)
  JOIN jiwar.stays s ON s.org_id=q.org_id AND s.property_id=q.property_id AND s.stay_id::text=q.stay_id
  JOIN jiwar.rooms r ON r.org_id=q.org_id AND r.property_id=q.property_id AND r.room_id=d.room_id
  LEFT JOIN jiwar.service_history h ON h.org_id=q.org_id AND h.property_id=q.property_id
    AND h.stay_id=q.stay_id AND h.subject_id=q.subject_id AND h.reference=q.reference AND h.version=1
    AND h.created_at_ms=q.created_at_ms AND h.department_id=q.department_id
  JOIN jiwar.staff_grants g ON g.org_id=q.org_id AND g.property_id=q.property_id AND g.department_id=q.department_id
    AND g.subject_id::text=current_setting('jiwar.subject_id',true)
  LEFT JOIN LATERAL (
    SELECT v.* FROM jiwar.service_task_events v
    WHERE v.org_id=q.org_id AND v.property_id=q.property_id AND v.reference=q.reference
      AND v.department_id=q.department_id ORDER BY v.version DESC LIMIT 1
  ) e ON true
  WHERE jiwar.service_duty_scope(q.org_id,q.property_id,q.department_id)
    AND (wanted IS NULL OR q.reference=wanted)
    -- The default queue is active work, not a list of all old orders.
    -- Explicit detail, replay and completed filters still see terminal rows.
    AND (filter_state IS NOT NULL OR wanted IS NOT NULL OR e.state IS DISTINCT FROM 'completed')
    AND (filter_state IS NULL OR coalesce(e.state,'new')=filter_state)
    AND (before_ms IS NULL OR (q.created_at_ms,q.reference)<(before_ms,before_id))
    AND take BETWEEN 1 AND 51 AND g.active AND (g.can_assign OR g.can_accept
      OR (g.can_fulfill AND g.subject_id=e.assigned_to AND g.revision=e.assignment_revision))
  ORDER BY q.created_at_ms DESC,q.reference DESC LIMIT least(take,51)
  FOR SHARE OF s,r
$$;
REVOKE ALL ON FUNCTION jiwar.department_tasks(uuid,text,bigint,uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.department_tasks(uuid,text,bigint,uuid,integer) TO jiwar_runtime;

-- Neither the companion sharing the same room nor a future occupant may
-- read the caller's requests. Only public state changes enter this timeline.
CREATE INDEX service_guest_order ON jiwar.service_requests
  (org_id,property_id,stay_id,subject_id,created_at_ms DESC,reference DESC);
CREATE FUNCTION jiwar.guest_service_progress(wanted uuid)
RETURNS TABLE(reference uuid,created_at_ms bigint,title_en text,title_ar text,quantity bigint,
              total_minor bigint,currency text,version bigint,state text,history jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT q.reference,h.created_at_ms,d.title_en,d.title_ar,q.quantity,
    CASE WHEN wanted IS NOT NULL THEN q.total_minor END,
    CASE WHEN wanted IS NOT NULL THEN q.currency END,
    coalesce(e.version,h.version),coalesce(e.state,h.state),
    CASE WHEN wanted IS NOT NULL THEN
      jsonb_build_array(jsonb_build_object('status',h.state,'at',h.created_at_ms))
      || coalesce((SELECT jsonb_agg(jsonb_build_object('status',a.state,'at',a.created_at_ms)
          ORDER BY a.version) FROM jiwar.service_task_events a
          WHERE a.org_id=q.org_id AND a.property_id=q.property_id AND a.reference=q.reference
            AND a.command<>'assign'),'[]'::jsonb)
    END
  FROM jiwar.service_requests q
  JOIN jiwar.service_destinations d USING(org_id,property_id,reference)
  JOIN jiwar.service_history h ON h.org_id=q.org_id AND h.property_id=q.property_id
    AND h.stay_id=q.stay_id AND h.subject_id=q.subject_id AND h.reference=q.reference AND h.version=1
    AND h.created_at_ms=q.created_at_ms AND h.department_id=q.department_id
  JOIN jiwar.stays s ON s.org_id=q.org_id AND s.property_id=q.property_id AND s.stay_id::text=q.stay_id
  LEFT JOIN LATERAL (
    SELECT v.version,v.state FROM jiwar.service_task_events v
    WHERE v.org_id=q.org_id AND v.property_id=q.property_id AND v.reference=q.reference
    ORDER BY v.version DESC LIMIT 1
  ) e ON true
  WHERE (wanted IS NULL OR q.reference=wanted) AND q.org_id=current_setting('jiwar.visit_org',true)
    AND q.property_id=current_setting('jiwar.visit_property',true)
    AND q.stay_id=current_setting('jiwar.visit_stay',true)
    AND q.subject_id=current_setting('jiwar.subject_id',true)
    AND d.room_id::text=current_setting('jiwar.visit_room',true)
    AND s.room_id=d.room_id AND s.occupancy=d.occupancy AND s.state='active'
  ORDER BY q.created_at_ms DESC,q.reference DESC LIMIT 21
$$;
REVOKE ALL ON FUNCTION jiwar.guest_service_progress(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.guest_service_progress(uuid) TO jiwar_runtime;
