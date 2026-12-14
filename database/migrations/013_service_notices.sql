-- The outboxes remain authoritative. This is a scoped, replayable work index
-- and delivery ledger, NOT a transport receipt, staff acceptance or new order.
CREATE TABLE jiwar.service_notice_jobs (
  org_id text NOT NULL, property_id text NOT NULL, reference uuid NOT NULL, version bigint NOT NULL,
  event_id uuid NOT NULL, created_at_ms bigint NOT NULL, department_id text NOT NULL,
  phase text NOT NULL CHECK (phase IN ('baseline','pending','processed','review')),
  processed_at_ms bigint,
  PRIMARY KEY(org_id,property_id,reference,version),
  FOREIGN KEY(org_id,property_id,reference) REFERENCES jiwar.service_destinations,
  CHECK ((phase IN ('processed','review'))=(processed_at_ms IS NOT NULL))
);
CREATE INDEX pending_service_notices ON jiwar.service_notice_jobs
  (org_id,property_id,created_at_ms,reference,version) WHERE phase='pending';

CREATE TABLE jiwar.service_notice_effects (
  org_id text NOT NULL, property_id text NOT NULL, reference uuid NOT NULL, version bigint NOT NULL,
  topic text NOT NULL, subject_id uuid NOT NULL REFERENCES jiwar.subjects, subject_version bigint NOT NULL CHECK (subject_version>0),
  authority bigint NOT NULL CHECK (authority>0),
  purpose text NOT NULL CHECK (purpose IN ('activity','queue','assignee','clear')),
  decision text NOT NULL DEFAULT 'pending'
    CHECK (decision IN ('pending','materialized','reset','expired','revoked','review')),
  position bigint CHECK (position>0), cursor_token uuid, decided_at_ms bigint,
  PRIMARY KEY(org_id,property_id,reference,version,subject_id),
  FOREIGN KEY(org_id,property_id,reference,version) REFERENCES jiwar.service_notice_jobs,
  UNIQUE(org_id,property_id,topic,subject_id,subject_version,authority,position),
  UNIQUE(cursor_token),
  CHECK ((decision='pending')=(decided_at_ms IS NULL)),
  CHECK ((decision IN ('materialized','reset'))=(position IS NOT NULL)),
  CHECK ((position IS NULL)=(cursor_token IS NULL))
);

-- This row serializes positions until commit. Neither an earlier source
-- timestamp nor a sequence allocation is a safe delivery high-water mark.
CREATE TABLE jiwar.service_notice_streams (
  org_id text NOT NULL, property_id text NOT NULL, topic text NOT NULL,
  subject_id uuid NOT NULL REFERENCES jiwar.subjects, subject_version bigint NOT NULL CHECK (subject_version>0), authority bigint NOT NULL CHECK (authority>0),
  last_position bigint NOT NULL DEFAULT 0,
  reset_position bigint, reset_token uuid, reset_event uuid,
  FOREIGN KEY(org_id,property_id,reset_event) REFERENCES jiwar.reception_events,
  CHECK(num_nonnulls(reset_position,reset_token,reset_event) IN (0,3)
    AND (reset_position IS NULL OR reset_position BETWEEN 0 AND last_position)),
  PRIMARY KEY(org_id,property_id,topic,subject_id,subject_version,authority),
  FOREIGN KEY(org_id,property_id) REFERENCES jiwar.properties,
  CHECK(last_position>=0)
);

-- Temporary bootstrap is available only while migrating under the owner
-- role. The server entry points set their internal mode for one call.
CREATE FUNCTION jiwar.notice_scope(org text,hotel text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
  SELECT (current_setting('jiwar.notice_mode',true)='bootstrap' AND current_setting('role')='jiwar_owner')
      OR (current_setting('jiwar.notice_mode',true) IN ('capture','read','project')
       AND org=nullif(current_setting('jiwar.org_id',true),'')
       AND hotel=nullif(current_setting('jiwar.property_id',true),''))
$$;
REVOKE ALL ON FUNCTION jiwar.notice_scope(text,text) FROM PUBLIC;

DO $policies$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['service_notice_jobs','service_notice_effects','service_notice_streams'] LOOP
    EXECUTE format('ALTER TABLE jiwar.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE jiwar.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY notice_internal ON jiwar.%I TO jiwar_owner
                    USING (jiwar.notice_scope(org_id,property_id))',t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['service_requests','service_history','service_outbox','service_destinations',
    'service_task_events','service_task_outbox'] LOOP
    EXECUTE format('CREATE POLICY notice_source ON jiwar.%I FOR SELECT TO jiwar_owner
                    USING (jiwar.notice_scope(org_id,property_id))',t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['staff_grants','stays','guest_handovers'] LOOP
    EXECUTE format('CREATE POLICY notice_lock ON jiwar.%I TO jiwar_owner
                    USING (jiwar.notice_scope(org_id,property_id)) WITH CHECK(false)',t);
  END LOOP;
END $policies$;

-- A 002 event ID alone is not unique. Follow its complete composite key.
-- No destination or missing origin/outbox pair means no inferred audience.
CREATE VIEW jiwar.service_notice_sources AS
  SELECT q.org_id,q.property_id,q.reference,q.department_id,q.subject_id,q.stay_id,
    d.room_id,d.occupancy,a.event_id,a.version,a.created_at_ms,a.command,a.assigned_to,a.assignment_revision
  FROM jiwar.service_destinations d
  JOIN jiwar.service_requests q USING(org_id,property_id,reference)
  JOIN jiwar.service_history h ON h.org_id=q.org_id AND h.property_id=q.property_id AND h.reference=q.reference
    AND h.stay_id=q.stay_id AND h.subject_id=q.subject_id AND h.version=1 AND h.department_id=q.department_id
    AND h.created_at_ms=q.created_at_ms
  JOIN jiwar.service_outbox o ON o.org_id=h.org_id AND o.property_id=h.property_id AND o.event_id=h.event_id
    AND o.stay_id=h.stay_id AND o.subject_id=h.subject_id AND o.ready_at_ms=h.created_at_ms
  CROSS JOIN LATERAL (
    SELECT h.event_id,h.version,h.created_at_ms,'created'::text AS command,
      NULL::uuid AS assigned_to,NULL::bigint AS assignment_revision
    UNION ALL
    SELECT e.event_id,e.version,e.created_at_ms,e.command,e.assigned_to,e.assignment_revision
    FROM jiwar.service_task_events e JOIN jiwar.service_task_outbox b USING(org_id,property_id,event_id)
    WHERE e.org_id=q.org_id AND e.property_id=q.property_id AND e.reference=q.reference
      AND e.department_id=q.department_id AND b.ready_at_ms=e.created_at_ms
  ) a;
REVOKE ALL ON jiwar.service_notice_sources FROM PUBLIC;

-- Existing confirmed orders are visible through a fresh authorized snapshot.
-- Today's shifts do not establish yesterday's notification recipients.
SET LOCAL jiwar.notice_mode='bootstrap';
INSERT INTO jiwar.service_notice_jobs(org_id,property_id,reference,version,event_id,created_at_ms,department_id,phase)
  SELECT org_id,property_id,reference,version,event_id,created_at_ms,department_id,'baseline'
  FROM jiwar.service_notice_sources;
SET LOCAL jiwar.notice_mode='';


-- Insert the initial job only when 011's actual destination exists.
-- For subsequent changes 012 inserts its immutable outbox last. The
-- recipients are candidates, not a right to receive anything later.
CREATE FUNCTION jiwar.capture_service_notice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog
AS $$
DECLARE
  src jiwar.service_notice_sources;
  request_id uuid;
  revision_no bigint;
BEGIN
  PERFORM set_config('jiwar.notice_mode','capture',true);
  IF TG_TABLE_NAME='service_destinations' THEN
    request_id:=NEW.reference;
    revision_no:=1;
  ELSE
    SELECT e.reference,e.version INTO STRICT request_id,revision_no
      FROM jiwar.service_task_events e WHERE e.org_id=NEW.org_id
        AND e.property_id=NEW.property_id AND e.event_id=NEW.event_id;
  END IF;
  SELECT * INTO STRICT src FROM jiwar.service_notice_sources s
    WHERE s.org_id=NEW.org_id AND s.property_id=NEW.property_id
      AND s.reference=request_id AND s.version=revision_no;

  INSERT INTO jiwar.service_notice_jobs
    (org_id,property_id,reference,version,event_id,created_at_ms,department_id,phase)
    VALUES(src.org_id,src.property_id,src.reference,src.version,src.event_id,
           src.created_at_ms,src.department_id,'pending');
  IF src.command<>'assign' THEN
    INSERT INTO jiwar.service_notice_effects(org_id,property_id,reference,version,topic,subject_id,subject_version,authority,purpose)
      SELECT src.org_id,src.property_id,src.reference,src.version,'guest',u.subject_id,u.version,src.occupancy,'activity'
      FROM jiwar.subjects u WHERE u.subject_id=src.subject_id::uuid AND u.kind='guest' AND u.active;
  END IF;

  INSERT INTO jiwar.service_notice_effects(org_id,property_id,reference,version,topic,subject_id,subject_version,authority,purpose)
    SELECT src.org_id,src.property_id,src.reference,src.version,g.department_id,g.subject_id,s.version,g.revision,
      CASE WHEN g.can_assign OR g.can_accept THEN 'queue'
           WHEN g.subject_id=src.assigned_to AND g.revision=src.assignment_revision THEN 'assignee'
           ELSE 'clear' END
    FROM jiwar.staff_grants g JOIN jiwar.subjects s USING(subject_id)
    LEFT JOIN jiwar.service_task_events prior ON prior.org_id=src.org_id AND prior.property_id=src.property_id
      AND prior.reference=src.reference AND prior.version=src.version-1 AND prior.department_id=src.department_id
    WHERE g.org_id=src.org_id AND g.property_id=src.property_id AND g.department_id=src.department_id
      AND s.kind='staff' AND s.active AND g.active AND greatest(g.valid_from_ms,g.shift_from_ms)<=src.created_at_ms
      AND least(g.valid_until_ms,g.shift_until_ms)>src.created_at_ms
      AND (g.can_assign OR g.can_accept OR (g.can_fulfill AND (
        (g.subject_id=src.assigned_to AND g.revision=src.assignment_revision)
        OR (src.command='assign' AND g.subject_id=prior.assigned_to AND g.revision=prior.assignment_revision))));
  PERFORM set_config('jiwar.notice_mode','',true);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION jiwar.capture_service_notice() FROM PUBLIC;
CREATE TRIGGER notice_created AFTER INSERT ON jiwar.service_destinations
  FOR EACH ROW EXECUTE FUNCTION jiwar.capture_service_notice();
CREATE TRIGGER notice_updated AFTER INSERT ON jiwar.service_task_outbox
  FOR EACH ROW EXECUTE FUNCTION jiwar.capture_service_notice();


-- A committed departure changes what an authorized staff snapshot may show
-- even if every service event has already been acknowledged. Rotate only a
-- safety boundary, never delivery positions or the history of a business task.
-- This also covers a snapshot made before any projections existed.
CREATE FUNCTION jiwar.reset_departed_service_streams()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  PERFORM set_config('jiwar.notice_mode','capture',true);
  -- Reception already holds the changed stay. Never take grant locks after
  -- that lock. Observer keys include both authority revisions, and reads
  -- recheck both live authorities. Lock stream heads in projector order.
  WITH affected AS (
    SELECT DISTINCT g.subject_id,u.version AS subject_version,g.department_id AS topic,g.revision AS authority
    FROM jiwar.stays s
    JOIN jiwar.service_requests q ON q.org_id=s.org_id AND q.property_id=s.property_id AND q.stay_id=s.stay_id::text
    JOIN jiwar.service_destinations d ON d.org_id=q.org_id AND d.property_id=q.property_id AND d.reference=q.reference
      AND d.room_id=NEW.room_id AND d.occupancy=s.occupancy-1
    JOIN jiwar.service_notice_jobs j ON j.org_id=q.org_id AND j.property_id=q.property_id AND j.reference=q.reference
      AND j.department_id=q.department_id AND j.version=1
    LEFT JOIN LATERAL (
      SELECT e.assigned_to,e.assignment_revision FROM jiwar.service_task_events e
      WHERE e.org_id=q.org_id AND e.property_id=q.property_id AND e.reference=q.reference
        AND e.department_id=q.department_id ORDER BY e.version DESC LIMIT 1
    ) latest ON true
    JOIN jiwar.staff_grants g ON g.org_id=q.org_id AND g.property_id=q.property_id AND g.department_id=q.department_id
    JOIN jiwar.subjects u ON u.subject_id=g.subject_id
    WHERE s.org_id=NEW.org_id AND s.property_id=NEW.property_id AND s.stay_id=NEW.stay_id AND s.revision=NEW.stay_revision
      AND ((NEW.command='close' AND s.state='closed')
        OR (NEW.command='transfer' AND s.state='active' AND s.room_id=NEW.destination_id))
      AND g.active AND u.active AND u.kind='staff'
      AND greatest(g.valid_from_ms,g.shift_from_ms)<=NEW.committed_at_ms
      AND least(g.valid_until_ms,g.shift_until_ms)>NEW.committed_at_ms
      AND (g.can_assign OR g.can_accept OR (g.can_fulfill AND g.subject_id=latest.assigned_to
        AND g.revision=latest.assignment_revision))
  )
  INSERT INTO jiwar.service_notice_streams AS head
    (org_id,property_id,topic,subject_id,subject_version,authority,reset_position,reset_token,reset_event)
    SELECT NEW.org_id,NEW.property_id,topic,subject_id,subject_version,authority,0,gen_random_uuid(),NEW.operation_id
      FROM affected ORDER BY subject_id,topic
    ON CONFLICT(org_id,property_id,topic,subject_id,subject_version,authority)
      DO UPDATE SET reset_position=head.last_position,reset_token=EXCLUDED.reset_token,reset_event=EXCLUDED.reset_event;
  PERFORM set_config('jiwar.notice_mode','',true);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION jiwar.reset_departed_service_streams() FROM PUBLIC;
CREATE TRIGGER notice_departure AFTER INSERT ON jiwar.reception_events
  FOR EACH ROW WHEN (NEW.command IN ('close','transfer')) EXECUTE FUNCTION jiwar.reset_departed_service_streams();

-- One small transaction per ready event. A competitor may progress another
-- request but not skip an earlier in-flight version of this request. The
-- application explicitly rotates the selected property outside this function.
CREATE FUNCTION jiwar.project_service_notice()
RETURNS TABLE(materialized integer,suppressed integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  org text:=current_setting('jiwar.org_id',true);
  hotel text:=current_setting('jiwar.property_id',true);
  job jiwar.service_notice_jobs;
  src jiwar.service_notice_sources;
  item jiwar.service_notice_effects;
  last_assignment record;
  arrival bigint;
  departure bigint;
  guest_until bigint;
  decided bigint;
  outcome text;
  ordinal bigint;
BEGIN
  PERFORM set_config('jiwar.notice_mode','project',true);
  SELECT j.* INTO job FROM jiwar.service_notice_jobs j
    WHERE j.org_id=org AND j.property_id=hotel AND j.phase='pending'
      AND NOT EXISTS (SELECT FROM jiwar.service_notice_jobs prior
        WHERE prior.org_id=j.org_id AND prior.property_id=j.property_id
          AND prior.reference=j.reference AND prior.version<j.version AND prior.phase='pending')
    ORDER BY j.created_at_ms,j.reference,j.version LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
  IF NOT FOUND THEN PERFORM set_config('jiwar.notice_mode','',true); RETURN; END IF;

  SELECT s.* INTO src FROM jiwar.service_notice_sources s
    WHERE s.org_id=org AND s.property_id=hotel AND s.reference=job.reference AND s.version=job.version
      AND s.event_id=job.event_id AND s.department_id=job.department_id AND s.created_at_ms=job.created_at_ms;
  IF NOT FOUND THEN
    decided:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
    UPDATE jiwar.service_notice_effects SET decision='review',decided_at_ms=decided
      WHERE org_id=org AND property_id=hotel AND reference=job.reference AND version=job.version;
    GET DIAGNOSTICS suppressed=ROW_COUNT;
    UPDATE jiwar.service_notice_jobs SET phase='review',processed_at_ms=decided
      WHERE org_id=org AND property_id=hotel AND reference=job.reference AND version=job.version;
    materialized:=0;
    RETURN NEXT;
    PERFORM set_config('jiwar.notice_mode','',true); RETURN;
  END IF;

  -- Lock the proposed staff, the same request as 012 and the original
  -- occupancy. Reading a prior source alone never authorizes disclosure.
  PERFORM g.subject_id FROM jiwar.service_notice_effects e JOIN jiwar.staff_grants g
    ON g.org_id=e.org_id AND g.property_id=e.property_id AND g.department_id=e.topic AND g.subject_id=e.subject_id
    JOIN jiwar.subjects u ON u.subject_id=g.subject_id
    WHERE e.org_id=org AND e.property_id=hotel AND e.reference=job.reference AND e.version=job.version
    ORDER BY g.subject_id FOR SHARE OF g,u;
  PERFORM pg_advisory_xact_lock(122,hashtext(jsonb_build_array(org,hotel,job.reference)::text));
  SELECT t.assigned_to,t.assignment_revision INTO last_assignment
    FROM jiwar.service_task_events t WHERE t.org_id=org AND t.property_id=hotel
      AND t.reference=job.reference ORDER BY t.version DESC LIMIT 1;
  SELECT s.starts_at_ms,s.ends_at_ms INTO arrival,departure FROM jiwar.stays s
    WHERE s.org_id=org AND s.property_id=hotel AND s.stay_id=src.stay_id::uuid
      AND s.room_id=src.room_id AND s.occupancy=src.occupancy AND s.state='active' FOR SHARE;
  IF src.command<>'assign' AND arrival IS NOT NULL THEN
    SELECT a.valid_until_ms INTO guest_until FROM jiwar.guest_handovers h
      CROSS JOIN LATERAL jiwar.lock_guest_access(h.session_hash) a
      WHERE h.org_id=org AND h.property_id=hotel AND h.guest_id=src.subject_id::uuid
        AND h.stay_id=src.stay_id::uuid AND h.occupancy=src.occupancy AND h.room_id=src.room_id
        AND a.org_id=org AND a.property_id=hotel AND a.subject_id=h.guest_id;
  END IF;

  materialized:=0; suppressed:=0;
  FOR item IN SELECT * FROM jiwar.service_notice_effects e
    WHERE e.org_id=org AND e.property_id=hotel AND e.reference=job.reference AND e.version=job.version
    ORDER BY e.subject_id
  LOOP
    INSERT INTO jiwar.service_notice_streams(org_id,property_id,topic,subject_id,subject_version,authority)
      VALUES(org,hotel,item.topic,item.subject_id,item.subject_version,item.authority) ON CONFLICT DO NOTHING;
    PERFORM 1 FROM jiwar.service_notice_streams WHERE org_id=org AND property_id=hotel
      AND topic=item.topic AND subject_id=item.subject_id AND subject_version=item.subject_version AND authority=item.authority FOR UPDATE;
  END LOOP;

  -- A later recipient stream may have blocked long enough to end an
  -- earlier recipient's shift. Sample once, after every resource lock.
  decided:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  FOR item IN SELECT * FROM jiwar.service_notice_effects e
    WHERE e.org_id=org AND e.property_id=hotel AND e.reference=job.reference AND e.version=job.version
    ORDER BY e.subject_id
  LOOP
    ordinal:=NULL;
    IF arrival IS NULL OR decided<job.created_at_ms OR decided<arrival OR decided>=departure THEN
      outcome:='expired';
    ELSIF item.purpose='activity' THEN
      outcome:=CASE WHEN guest_until>decided THEN 'materialized' ELSE 'revoked' END;
    ELSIF NOT EXISTS (SELECT FROM jiwar.staff_grants g JOIN jiwar.subjects u USING(subject_id)
      WHERE g.org_id=org AND g.property_id=hotel AND g.department_id=item.topic
        AND g.subject_id=item.subject_id AND g.active AND u.kind='staff' AND u.active
        AND u.version=item.subject_version AND g.revision=item.authority AND greatest(g.valid_from_ms,g.shift_from_ms)<=decided
        AND least(g.valid_until_ms,g.shift_until_ms)>decided
        AND ((item.purpose='queue' AND (g.can_assign OR g.can_accept))
          OR (item.purpose IN ('assignee','clear') AND g.can_fulfill))) THEN
      outcome:='revoked';
    ELSIF item.purpose='clear' THEN
      outcome:='reset';
    ELSIF item.purpose='assignee' AND (last_assignment.assigned_to IS DISTINCT FROM item.subject_id OR
        last_assignment.assignment_revision IS DISTINCT FROM item.authority) THEN
      outcome:='revoked';
    ELSE
      outcome:='materialized';
    END IF;
    IF outcome IN ('materialized','reset') THEN
      UPDATE jiwar.service_notice_streams SET last_position=last_position+1
        WHERE org_id=org AND property_id=hotel AND topic=item.topic
          AND subject_id=item.subject_id AND subject_version=item.subject_version AND authority=item.authority RETURNING last_position INTO STRICT ordinal;
    END IF;
    UPDATE jiwar.service_notice_effects SET decision=outcome,decided_at_ms=decided,position=ordinal,
      cursor_token=CASE WHEN ordinal IS NOT NULL THEN gen_random_uuid() END
      WHERE org_id=org AND property_id=hotel AND reference=job.reference
        AND version=job.version AND subject_id=item.subject_id;
    IF outcome='materialized' THEN materialized:=materialized+1; ELSE suppressed:=suppressed+1; END IF;
  END LOOP;
  UPDATE jiwar.service_notice_jobs SET phase='processed',
    processed_at_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint
    WHERE org_id=org AND property_id=hotel AND reference=job.reference AND version=job.version;
  PERFORM set_config('jiwar.notice_mode','',true);
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION jiwar.project_service_notice() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.project_service_notice() TO jiwar_projector;


-- A cursor never grants access. Read only under the application session,
-- membership or current-occupancy locks; the caller rechecks after this read.
-- The deterministic empty-stream token is not an access key and creates no
-- receipt, even on the first read. Only delivered or reset effects have a position.
CREATE FUNCTION jiwar.read_service_notices(prior uuid)
RETURNS TABLE(kind text,cursor uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  org text:=current_setting('jiwar.org_id',true);
  hotel text:=current_setting('jiwar.property_id',true);
  person uuid:=nullif(current_setting('jiwar.subject_id',true),'')::uuid;
  visit text:=nullif(current_setting('jiwar.stay_id',true),'');
  channel text:=current_setting('jiwar.department_id',true);
  identity_version bigint;
  revision_no bigint;
  origin uuid;
  high bigint;
  barrier bigint;
  boundary_token uuid;
  previous bigint;
  witnessed bigint;
  start_at bigint;
  end_at bigint;
  checked bigint;
  ref uuid;
BEGIN
  PERFORM set_config('jiwar.notice_mode','read',true);
  IF visit IS NOT NULL AND channel='' THEN
    channel:='guest';
    SELECT u.version,h.occupancy INTO identity_version,revision_no
      FROM jiwar.guest_handovers h JOIN jiwar.subjects u ON u.subject_id=h.guest_id
      WHERE h.org_id=org AND h.property_id=hotel AND h.guest_id=person AND u.active AND u.kind='guest'
        AND h.stay_id::text=visit AND h.room_id::text=current_setting('jiwar.visit_room',true)
        AND h.withdrawn_at_ms IS NULL AND encode(h.session_hash,'hex')=current_setting('jiwar.guest_session',true);
  ELSIF jiwar.service_duty_scope(org,hotel,channel) THEN
    SELECT u.version,g.revision INTO identity_version,revision_no
      FROM jiwar.staff_grants g JOIN jiwar.subjects u USING(subject_id)
      WHERE g.org_id=org AND g.property_id=hotel AND g.department_id=channel
        AND g.subject_id=person AND u.active AND u.kind='staff' AND g.active
        AND (g.can_assign OR g.can_accept OR g.can_fulfill);
  END IF;
  IF revision_no IS NULL THEN PERFORM set_config('jiwar.notice_mode','',true); RETURN; END IF;

  origin:=left(encode(sha256(convert_to(jsonb_build_array('initial',org,hotel,channel,
    person,identity_version,revision_no)::text,'UTF8')),'hex'),32)::uuid;
  SELECT s.last_position,s.reset_position,s.reset_token INTO high,barrier,boundary_token
    FROM jiwar.service_notice_streams s
    WHERE s.org_id=org AND s.property_id=hotel AND s.topic=channel AND s.subject_id=person
      AND s.subject_version=identity_version AND s.authority=revision_no;
  high:=coalesce(high,0);
  IF high=barrier THEN
    cursor:=boundary_token;
  ELSIF high=0 THEN
    cursor:=origin;
  ELSE
    SELECT e.cursor_token INTO STRICT cursor FROM jiwar.service_notice_effects e
      WHERE e.org_id=org AND e.property_id=hotel AND e.topic=channel AND e.subject_id=person
        AND e.subject_version=identity_version AND e.authority=revision_no AND e.position=high;
  END IF;
  kind:='snapshot';
  IF prior IS NULL THEN RETURN NEXT; PERFORM set_config('jiwar.notice_mode','',true); RETURN; END IF;
  IF prior=cursor THEN kind:='current'; RETURN NEXT; PERFORM set_config('jiwar.notice_mode','',true); RETURN; END IF;
  IF prior=boundary_token THEN previous:=barrier;
  ELSIF prior=origin THEN previous:=0;
  ELSE
    SELECT e.position INTO previous FROM jiwar.service_notice_effects e
      WHERE e.org_id=org AND e.property_id=hotel AND e.topic=channel AND e.subject_id=person
        AND e.subject_version=identity_version AND e.authority=revision_no AND e.cursor_token=prior;
  END IF;
  -- Catch up from the acknowledged safety marker, never through it.
  IF previous IS NULL OR high-previous NOT BETWEEN 1 AND 128
      OR (previous<=barrier AND prior IS DISTINCT FROM boundary_token) THEN
    RETURN NEXT; PERFORM set_config('jiwar.notice_mode','',true); RETURN;
  END IF;

  -- A lost gap, new assignment, departed room or explicit withdrawal
  -- requires a fresh snapshot, never replay of the previous delivery.
  IF channel='guest' THEN
    SELECT count(*) INTO witnessed FROM jiwar.service_notice_effects e
      WHERE e.org_id=org AND e.property_id=hotel AND e.topic=channel AND e.subject_id=person
        AND e.subject_version=identity_version AND e.authority=revision_no
        AND e.position>previous AND e.position<=high AND e.decision='materialized';
  ELSE
    FOR ref IN SELECT DISTINCT e.reference FROM jiwar.service_notice_effects e
      WHERE e.org_id=org AND e.property_id=hotel AND e.topic=channel AND e.subject_id=person
        AND e.subject_version=identity_version AND e.authority=revision_no
        AND e.position>previous AND e.position<=high ORDER BY e.reference
    LOOP
      PERFORM pg_advisory_xact_lock(122,hashtext(jsonb_build_array(org,hotel,ref)::text));
    END LOOP;
    SELECT count(*),max(t.starts_at_ms),min(t.ends_at_ms) INTO witnessed,start_at,end_at
      FROM jiwar.service_notice_effects e
      CROSS JOIN LATERAL jiwar.department_tasks(e.reference,NULL,NULL,NULL,1) t
      WHERE e.org_id=org AND e.property_id=hotel AND e.topic=channel AND e.subject_id=person
        AND e.subject_version=identity_version AND e.authority=revision_no
        AND e.position>previous AND e.position<=high AND e.decision='materialized' AND t.stay_active;
    checked:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
    IF checked<start_at OR checked>=end_at THEN RETURN NEXT; PERFORM set_config('jiwar.notice_mode','',true); RETURN; END IF;
  END IF;
  IF witnessed=high-previous THEN kind:='invalidate'; END IF;
  PERFORM set_config('jiwar.notice_mode','',true);
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION jiwar.read_service_notices(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.read_service_notices(uuid) TO jiwar_runtime;
