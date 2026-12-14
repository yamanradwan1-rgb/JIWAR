-- Disabled unless a trusted test fixture installs an explicit policy. No
-- implicit timeout, retroactive job or production notification channel.
CREATE TABLE jiwar.service_follow_up_policies (
  org_id text NOT NULL, property_id text NOT NULL, department_id text NOT NULL, service_id text NOT NULL,
  revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
  active boolean NOT NULL DEFAULT false,
  valid_from_ms bigint NOT NULL, valid_until_ms bigint NOT NULL,
  accept_ms integer NOT NULL, follow_ms integer NOT NULL, intervene_ms integer NOT NULL,
  PRIMARY KEY (org_id,property_id,department_id,service_id,revision),
  FOREIGN KEY (org_id,property_id) REFERENCES jiwar.properties,
  CHECK (department_id IN ('housekeeping','reception','maintenance','food-beverage')),
  CHECK (service_id<>'' AND valid_from_ms>=0 AND valid_until_ms<=9007199254740991 AND valid_from_ms<valid_until_ms),
  CHECK (0<accept_ms AND accept_ms<follow_ms AND follow_ms<intervene_ms)
);
CREATE UNIQUE INDEX one_follow_up_policy ON jiwar.service_follow_up_policies
  (org_id,property_id,department_id,service_id) WHERE active;

-- Once published a revision can be retired, never edited or reactivated.
CREATE FUNCTION jiwar.retire_follow_up_policy() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog AS $$
BEGIN
  IF TG_OP='DELETE' OR NOT OLD.active OR NEW.active OR
    to_jsonb(NEW)-'active' IS DISTINCT FROM to_jsonb(OLD)-'active' THEN
    RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Retire an old policy and insert a new revision';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION jiwar.retire_follow_up_policy() FROM PUBLIC;
CREATE TRIGGER immutable_follow_up BEFORE DELETE OR UPDATE ON jiwar.service_follow_up_policies
  FOR EACH ROW EXECUTE FUNCTION jiwar.retire_follow_up_policy();

CREATE TABLE jiwar.service_follow_up_jobs (
  org_id text NOT NULL, property_id text NOT NULL, department_id text NOT NULL, service_id text NOT NULL,
  policy_revision bigint NOT NULL, reference uuid NOT NULL, alert_id uuid NOT NULL DEFAULT gen_random_uuid(),
  reason text NOT NULL CHECK (reason IN ('acceptance_due','follow_up_due','intervention')),
  due_at_ms bigint NOT NULL CHECK (due_at_ms BETWEEN 1 AND 9007199254740991),
  decision text CHECK (decision IN ('issued','suppressed','review')),
  decided_at_ms bigint, observed_version bigint,
  PRIMARY KEY (org_id,property_id,department_id,alert_id),
  UNIQUE (org_id,property_id,reference,policy_revision,reason),
  FOREIGN KEY (org_id,property_id,department_id,service_id,policy_revision)
    REFERENCES jiwar.service_follow_up_policies,
  FOREIGN KEY (org_id,property_id,reference) REFERENCES jiwar.service_destinations,
  CHECK ((decision IS NULL)=(decided_at_ms IS NULL) AND decided_at_ms>=due_at_ms),
  CHECK (decision IS DISTINCT FROM 'issued' OR observed_version IS NOT NULL)
);
CREATE INDEX due_follow_up ON jiwar.service_follow_up_jobs
  (org_id,property_id,due_at_ms,alert_id) WHERE decision IS NULL;

CREATE TABLE jiwar.service_follow_up_recipients (
  org_id text NOT NULL, property_id text NOT NULL, department_id text NOT NULL, alert_id uuid NOT NULL,
  subject_id uuid NOT NULL, subject_version bigint NOT NULL, membership_revision bigint NOT NULL,
  appointment_revision bigint NOT NULL, due_at_ms bigint NOT NULL,
  PRIMARY KEY (org_id,property_id,department_id,subject_id,alert_id),
  FOREIGN KEY (org_id,property_id,department_id,alert_id) REFERENCES jiwar.service_follow_up_jobs,
  FOREIGN KEY (org_id,property_id,department_id,subject_id) REFERENCES jiwar.service_supervisors
);
CREATE INDEX supervisor_inbox ON jiwar.service_follow_up_recipients
  (org_id,property_id,department_id,subject_id,subject_version,membership_revision,appointment_revision,due_at_ms,alert_id);
-- These are decisions, not delivery records. No inbox or acknowledgment
-- can ever join to this relation. Only a locked, active appointment enters
-- the cohort. Retired appointments and unrelated people are not enumerated.
CREATE TABLE jiwar.service_follow_up_exclusions (
  org_id text NOT NULL, property_id text NOT NULL, department_id text NOT NULL, alert_id uuid NOT NULL,
  subject_id uuid NOT NULL, subject_version bigint NOT NULL, membership_revision bigint NOT NULL,
  appointment_revision bigint NOT NULL, reason text NOT NULL CHECK (reason IN ('changed_generation','outside_window')),
  PRIMARY KEY (org_id,property_id,department_id,subject_id,alert_id),
  FOREIGN KEY (org_id,property_id,department_id,alert_id) REFERENCES jiwar.service_follow_up_jobs,
  FOREIGN KEY (org_id,property_id,department_id,subject_id) REFERENCES jiwar.service_supervisors
);
ALTER TABLE jiwar.service_follow_up_exclusions ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_follow_up_exclusions FORCE ROW LEVEL SECURITY;
CREATE POLICY record_follow_up_exclusion ON jiwar.service_follow_up_exclusions FOR INSERT TO jiwar_owner
  WITH CHECK (jiwar.notice_scope(org_id,property_id) AND current_setting('jiwar.notice_mode',true)='project'
    AND department_id=current_setting('jiwar.follow_department',true)
    AND current_setting('jiwar.subject_id',true)='' AND current_setting('jiwar.stay_id',true)='');

CREATE TABLE jiwar.service_follow_up_acknowledgments (
  org_id text NOT NULL, property_id text NOT NULL, department_id text NOT NULL, subject_id uuid NOT NULL,
  alert_id uuid NOT NULL, operation_id uuid NOT NULL, recorded_at_ms bigint NOT NULL,
  PRIMARY KEY (org_id,property_id,department_id,subject_id,alert_id),
  UNIQUE (org_id,property_id,department_id,subject_id,operation_id),
  FOREIGN KEY (org_id,property_id,department_id,subject_id,alert_id) REFERENCES jiwar.service_follow_up_recipients
);

-- Use 013's property boundary. New relations are not readable by the
-- application roles. An actor never lists the appointments for a hotel.
DO $policies$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['service_follow_up_policies','service_follow_up_jobs',
    'service_follow_up_recipients','service_follow_up_acknowledgments'] LOOP
    EXECUTE format('ALTER TABLE jiwar.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE jiwar.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY follow_up_internal ON jiwar.%I FOR ALL TO jiwar_owner
      USING (jiwar.notice_scope(org_id,property_id)
        AND (current_setting(''jiwar.notice_mode'',true) IN (''project'',''capture'')
          OR jiwar.service_duty_scope(org_id,property_id,department_id)))',t);
  END LOOP;
END $policies$;
CREATE POLICY observe_follow_up_supervisors ON jiwar.service_supervisors FOR ALL TO jiwar_owner
  USING (jiwar.notice_scope(org_id,property_id) AND current_setting('jiwar.notice_mode',true)='project'
     AND department_id=current_setting('jiwar.follow_department',true)
     AND current_setting('jiwar.subject_id',true)='' AND current_setting('jiwar.stay_id',true)='')
  WITH CHECK(false);

-- Guest creation schedules deadlines only. Do not look up or lock
-- supervisors in a guest transaction, or treat a deadline as a task event.
CREATE FUNCTION jiwar.capture_service_follow_up() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO jiwar.service_follow_up_jobs(org_id,property_id,department_id,service_id,policy_revision,
                                         reference,reason,due_at_ms)
    SELECT q.org_id,q.property_id,q.department_id,q.service_id,p.revision,q.reference,
      timer.reason,q.created_at_ms+timer.delay_ms
    FROM jiwar.service_requests q JOIN jiwar.service_follow_up_policies p
      USING (org_id,property_id,department_id,service_id)
    CROSS JOIN LATERAL (VALUES ('acceptance_due',p.accept_ms),('follow_up_due',p.follow_ms),
                                ('intervention',p.intervene_ms)) timer(reason,delay_ms)
    WHERE q.org_id=NEW.org_id AND q.property_id=NEW.property_id AND q.reference=NEW.reference
      AND q.department_id=NEW.department_id AND p.active AND q.created_at_ms>=p.valid_from_ms
      AND q.created_at_ms<p.valid_until_ms;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION jiwar.capture_service_follow_up() FROM PUBLIC;
CREATE TRIGGER acceptance_window AFTER INSERT ON jiwar.service_notice_jobs
  FOR EACH ROW WHEN (NEW.version=1 AND NEW.phase='pending') EXECUTE FUNCTION jiwar.capture_service_follow_up();

-- Change detection follows the real destination and immutable paired
-- business history. A missing origin or unpaired latest command is a
-- review condition, not a new unaccepted request.
CREATE VIEW jiwar.follow_up_tasks AS
  SELECT q.org_id,q.property_id,q.department_id,q.service_id,q.reference,
    o.stay_id::uuid AS stay_id,o.room_id,o.occupancy,
    coalesce(e.version,1) AS version,coalesce(e.state,'new') AS state
  FROM jiwar.service_requests q
  JOIN jiwar.service_notice_sources o USING(org_id,property_id,department_id,reference)
  JOIN jiwar.service_notice_jobs j ON j.org_id=o.org_id AND j.property_id=o.property_id
    AND j.reference=o.reference AND j.version=o.version AND j.event_id=o.event_id AND j.department_id=q.department_id
  LEFT JOIN LATERAL (
    SELECT a.version,a.state,a.event_id FROM jiwar.service_task_events a
      WHERE a.org_id=q.org_id AND a.property_id=q.property_id AND a.reference=q.reference
        AND a.department_id=q.department_id ORDER BY a.version DESC LIMIT 1
  ) e ON true
  WHERE o.version=1 AND (e.event_id IS NULL OR EXISTS (
    SELECT 1 FROM jiwar.service_notice_sources c
      WHERE c.org_id=q.org_id AND c.property_id=q.property_id AND c.reference=q.reference
        AND c.department_id=q.department_id AND c.event_id=e.event_id AND c.version=e.version));
REVOKE ALL ON jiwar.follow_up_tasks FROM PUBLIC;

-- Projection takes one due head. Multiple timers do not mint multiple
-- business versions. Delivery decisions and all recipients commit together.
CREATE FUNCTION jiwar.project_service_follow_up()
RETURNS TABLE(decision text, recipients integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  org text:=current_setting('jiwar.org_id',true);
  hotel text:=current_setting('jiwar.property_id',true);
  timer jiwar.service_follow_up_jobs;
  task jiwar.follow_up_tasks;
  policy jiwar.service_follow_up_policies;
  visit jiwar.stays;
  candidates uuid[];
  checked bigint:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
BEGIN
  PERFORM set_config('jiwar.notice_mode','project',true);
  SELECT j.* INTO timer FROM jiwar.service_follow_up_jobs j WHERE j.org_id=org AND j.property_id=hotel
    AND j.decision IS NULL AND j.due_at_ms<=checked AND NOT EXISTS (
      SELECT FROM jiwar.service_follow_up_jobs prev WHERE prev.org_id=org AND prev.property_id=hotel
        AND prev.reference=j.reference AND prev.decision IS NULL AND prev.due_at_ms<j.due_at_ms)
    ORDER BY j.due_at_ms,j.alert_id LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
  IF NOT FOUND THEN
    PERFORM set_config('jiwar.notice_mode','',true);
    RETURN;
  END IF;
  PERFORM set_config('jiwar.follow_department',timer.department_id,true);
  SELECT p.* INTO STRICT policy FROM jiwar.service_follow_up_policies p
    WHERE p.org_id=org AND p.property_id=hotel AND p.service_id=timer.service_id
      AND p.department_id=timer.department_id AND p.revision=timer.policy_revision FOR SHARE;
  SELECT array_agg(c.subject_id) INTO candidates FROM (
    SELECT a.subject_id FROM jiwar.service_supervisors a
    JOIN jiwar.staff_grants g USING(org_id,property_id,department_id,subject_id)
    JOIN jiwar.subjects s USING(subject_id)
    WHERE a.org_id=org AND a.property_id=hotel AND a.department_id=timer.department_id
      AND a.active
    ORDER BY a.subject_id FOR SHARE OF g,s,a
  ) c;
  -- Same request lock as staff acceptance and completion, before the
  -- occupancy lock. A fresh statement follows any actual wait.
  PERFORM pg_advisory_xact_lock(122,hashtext(jsonb_build_array(org,hotel,timer.reference)::text));
  SELECT t.* INTO task FROM jiwar.follow_up_tasks t
    WHERE t.org_id=org AND t.property_id=hotel AND t.reference=timer.reference
      AND t.department_id=timer.department_id AND t.service_id=timer.service_id;
  SELECT s.* INTO visit FROM jiwar.stays s WHERE s.org_id=org AND s.property_id=hotel
    AND s.stay_id=task.stay_id AND s.occupancy=task.occupancy AND s.room_id=task.room_id FOR SHARE;
  checked:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  recipients:=0;
  IF checked<timer.due_at_ms THEN
    PERFORM set_config('jiwar.notice_mode','',true);
    PERFORM set_config('jiwar.follow_department','',true);
    RETURN;
  ELSIF task.reference IS NULL THEN
    decision:='review';
  ELSIF NOT policy.active OR NOT (checked>=policy.valid_from_ms AND checked<policy.valid_until_ms)
    OR visit.state IS DISTINCT FROM 'active' OR NOT (checked>=visit.starts_at_ms AND checked<visit.ends_at_ms)
    OR task.state='completed' OR (timer.reason='acceptance_due' AND task.state<>'new') THEN
    decision:='suppressed';
  ELSE
    WITH cohort AS MATERIALIZED (
      SELECT a.subject_id,a.subject_version,a.membership_revision,a.appointment_revision,
        CASE WHEN NOT g.active OR NOT s.active OR s.kind<>'staff'
               OR a.membership_revision<>g.revision OR a.subject_version<>s.version THEN 'changed_generation'
             WHEN greatest(a.valid_from_ms,g.shift_from_ms,g.valid_from_ms)>checked
               OR least(a.valid_until_ms,g.shift_until_ms,g.valid_until_ms)<=checked THEN 'outside_window'
        END AS exclusion
      FROM jiwar.service_supervisors a JOIN jiwar.staff_grants g USING(org_id,property_id,department_id,subject_id)
      JOIN jiwar.subjects s USING(subject_id)
      WHERE a.org_id=org AND a.property_id=hotel AND a.department_id=timer.department_id
        AND a.subject_id=ANY(candidates)
    ), excluded AS (
      INSERT INTO jiwar.service_follow_up_exclusions
        (org_id,property_id,department_id,subject_id,alert_id,subject_version,membership_revision,appointment_revision,reason)
        SELECT org,hotel,timer.department_id,c.subject_id,timer.alert_id,c.subject_version,
               c.membership_revision,c.appointment_revision,c.exclusion FROM cohort c WHERE c.exclusion IS NOT NULL
    )
    INSERT INTO jiwar.service_follow_up_recipients
      (org_id,property_id,department_id,subject_id,alert_id,subject_version,membership_revision,appointment_revision,due_at_ms)
      SELECT org,hotel,timer.department_id,c.subject_id,timer.alert_id,c.subject_version,
             c.membership_revision,c.appointment_revision,timer.due_at_ms FROM cohort c WHERE c.exclusion IS NULL;
    GET DIAGNOSTICS recipients=ROW_COUNT;
    decision:=CASE WHEN recipients>0 THEN 'issued' ELSE 'review' END;
  END IF;
  UPDATE jiwar.service_follow_up_jobs j SET decision=project_service_follow_up.decision,
    decided_at_ms=checked,observed_version=task.version
    WHERE j.org_id=org AND j.property_id=hotel AND j.department_id=timer.department_id AND j.alert_id=timer.alert_id;
  PERFORM set_config('jiwar.notice_mode','',true);
  PERFORM set_config('jiwar.follow_department','',true);
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION jiwar.project_service_follow_up() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.project_service_follow_up() TO jiwar_projector;

-- Single current recipient only. Supervisor identity and appointment are
-- independent of the request's assigned staff member and queue permissions.
CREATE VIEW jiwar.assigned_follow_up AS
  SELECT r.org_id,r.property_id,r.department_id,r.subject_id,r.due_at_ms,
         j.alert_id,j.reference,j.service_id,j.policy_revision,j.reason
  FROM jiwar.service_follow_up_recipients r
  JOIN jiwar.service_follow_up_jobs j USING(org_id,property_id,department_id,alert_id)
  JOIN jiwar.service_supervisors a USING(org_id,property_id,department_id,subject_id,
                                        subject_version,membership_revision,appointment_revision)
  WHERE j.decision='issued' AND a.active
    AND r.subject_id::text=current_setting('jiwar.subject_id',true)
    AND jiwar.service_duty_scope(r.org_id,r.property_id,r.department_id);
REVOKE ALL ON jiwar.assigned_follow_up FROM PUBLIC;

CREATE FUNCTION jiwar.supervisor_inbox(action text,wanted uuid,op uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
  org text:=current_setting('jiwar.org_id',true);
  hotel text:=current_setting('jiwar.property_id',true);
  dept text:=current_setting('jiwar.department_id',true);
  actor uuid:=nullif(current_setting('jiwar.subject_id',true),'')::uuid;
  person record;
  deadline bigint;
  checked bigint;
  task_id uuid;
  prior jiwar.service_follow_up_acknowledgments;
  item record;
  items jsonb:='[]'::jsonb;
  extra boolean:=false;
BEGIN
  IF action IS NULL OR NOT ((action='list' AND wanted IS NULL AND op IS NULL) OR
     (action IN ('acknowledge','receipt') AND wanted IS NOT NULL AND op IS NOT NULL))
    OR NOT coalesce(jiwar.service_duty_scope(org,hotel,dept),false) OR actor IS NULL THEN
    RETURN jsonb_build_object('kind','denied');
  END IF;

  -- The caller already holds the actor rows. Recheck the same triple
  -- of generations; an old effect cannot survive reappointment.
  SELECT greatest(a.valid_from_ms,g.valid_from_ms,g.shift_from_ms) AS starts,
         least(a.valid_until_ms,g.valid_until_ms,g.shift_until_ms) AS ends INTO person
    FROM jiwar.lock_service_supervisor() a
    JOIN jiwar.staff_grants g USING(org_id,property_id,department_id,subject_id)
    WHERE g.active AND g.revision=a.membership_revision FOR SHARE OF g;
  IF NOT FOUND THEN RETURN jsonb_build_object('kind','denied'); END IF;
  PERFORM 1 FROM jiwar.service_follow_up_policies p
    WHERE p.org_id=org AND p.property_id=hotel AND p.department_id=dept AND p.active
    ORDER BY p.service_id FOR SHARE;

  IF wanted IS NOT NULL THEN
    -- Serialize actor operation aliases first. Use the service state
    -- lock only for an authorized reference, never an arbitrary wire ID.
    PERFORM pg_advisory_xact_lock(123,hashtext(jsonb_build_array(org,hotel,dept,actor)::text));
    SELECT a.reference INTO task_id FROM jiwar.assigned_follow_up a WHERE a.alert_id=wanted;
    IF NOT FOUND THEN RETURN jsonb_build_object('kind','stale'); END IF;
    PERFORM pg_advisory_xact_lock(122,hashtext(jsonb_build_array(org,hotel,task_id)::text));
    SELECT r.* INTO prior FROM jiwar.service_follow_up_acknowledgments r
      WHERE r.org_id=org AND r.property_id=hotel AND r.department_id=dept AND r.subject_id=actor
        AND (r.operation_id=op OR r.alert_id=wanted);
    IF FOUND AND (prior.alert_id<>wanted OR prior.operation_id<>op) THEN
      RETURN jsonb_build_object('kind','stale');
    END IF;
  END IF;

  checked:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  IF checked<person.starts OR checked>=person.ends THEN RETURN jsonb_build_object('kind','denied'); END IF;
  SELECT min(p.valid_until_ms) INTO deadline FROM jiwar.service_follow_up_policies p
    WHERE p.org_id=org AND p.property_id=hotel AND p.department_id=dept AND p.active
      AND p.valid_from_ms<=checked AND checked<p.valid_until_ms;
  IF deadline IS NULL THEN RETURN jsonb_build_object('kind','disabled'); END IF;
  IF prior.recorded_at_ms IS NOT NULL THEN
    RETURN jsonb_build_object('kind','acknowledged','alertId',wanted,'recordedAt',prior.recorded_at_ms);
  END IF;

  FOR item IN
    SELECT a.alert_id,a.reference,a.reason,a.due_at_ms,s.ends_at_ms,p.valid_until_ms
    FROM jiwar.assigned_follow_up a
    JOIN jiwar.service_follow_up_policies p ON p.org_id=a.org_id AND p.property_id=a.property_id
      AND p.department_id=a.department_id AND p.service_id=a.service_id AND p.revision=a.policy_revision
    JOIN jiwar.follow_up_tasks t ON t.org_id=a.org_id AND t.property_id=a.property_id
      AND t.department_id=a.department_id AND t.reference=a.reference AND t.service_id=a.service_id
    JOIN jiwar.stays s ON s.org_id=t.org_id AND s.property_id=t.property_id
      AND s.stay_id=t.stay_id AND s.room_id=t.room_id AND s.occupancy=t.occupancy
    WHERE (wanted IS NULL OR a.alert_id=wanted) AND a.due_at_ms<=checked
      AND s.state='active' AND s.starts_at_ms<=checked AND checked<s.ends_at_ms
      AND p.active AND p.valid_from_ms<=checked AND checked<p.valid_until_ms
      AND t.state<>'completed' AND (a.reason<>'acceptance_due' OR t.state='new')
      AND NOT EXISTS (SELECT FROM jiwar.service_follow_up_acknowledgments b
        WHERE b.org_id=org AND b.property_id=hotel AND b.department_id=dept
          AND b.subject_id=actor AND b.alert_id=a.alert_id)
    ORDER BY a.due_at_ms,a.alert_id LIMIT 21 FOR SHARE OF s,p
  LOOP
    deadline:=least(deadline,item.ends_at_ms,item.valid_until_ms);
    IF wanted IS NOT NULL THEN
      checked:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
      IF checked<person.starts OR checked>=person.ends THEN RETURN jsonb_build_object('kind','denied'); END IF;
      IF checked>=deadline OR checked<item.due_at_ms THEN RETURN jsonb_build_object('kind','stale'); END IF;
      IF action='receipt' THEN RETURN jsonb_build_object('kind','not_recorded'); END IF;
      INSERT INTO jiwar.service_follow_up_acknowledgments
        VALUES(org,hotel,dept,actor,wanted,op,checked);
      RETURN jsonb_build_object('kind','acknowledged','alertId',wanted,'recordedAt',checked);
    END IF;
    IF jsonb_array_length(items)=20 THEN
      extra:=true;
    ELSE
      items:=items||jsonb_build_object('alertId',item.alert_id,'reference',item.reference,'department',dept,
                                     'reason',item.reason,'dueAt',item.due_at_ms);
    END IF;
  END LOOP;
  IF action<>'list' THEN RETURN jsonb_build_object('kind','stale'); END IF;
  RETURN jsonb_build_object('kind','alerts','items',items,'more',extra,'until',deadline);
END $$;
REVOKE ALL ON FUNCTION jiwar.supervisor_inbox(text,uuid,uuid) FROM PUBLIC;

CREATE FUNCTION jiwar.staff_follow_up(action text,wanted uuid,op uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result jsonb;
BEGIN
  PERFORM set_config('jiwar.notice_mode','read',true);
  result:=jiwar.supervisor_inbox(action,wanted,op);
  PERFORM set_config('jiwar.notice_mode','',true);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION jiwar.staff_follow_up(text,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.staff_follow_up(text,uuid,uuid) TO jiwar_runtime;
