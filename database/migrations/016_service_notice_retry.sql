-- Optional scoped lab policy. Nothing is enabled, delegated or seeded here.
-- No transport, external sender or consumer lease: the claim, local projection
-- and final disposition share one database transaction. Administrative setup
-- is outside application grants. Times are integer milliseconds.
CREATE TABLE jiwar.service_notice_retry_policy (
  org_id text NOT NULL,
  property_id text NOT NULL,
  policy_revision bigint NOT NULL CHECK (policy_revision BETWEEN 1 AND 9007199254740991),
  max_attempts integer NOT NULL CHECK (max_attempts BETWEEN 1 AND 16),
  base_ms integer NOT NULL CHECK (base_ms > 0),
  cap_ms integer NOT NULL CHECK (cap_ms >= base_ms),
  max_age_ms integer NOT NULL CHECK (max_age_ms > 0),
  review_queue text NOT NULL CHECK (review_queue ~ '^[a-z][a-z0-9_-]{0,47}$'),
  PRIMARY KEY (org_id,property_id),
  UNIQUE (org_id,property_id,policy_revision),
  FOREIGN KEY (org_id,property_id) REFERENCES jiwar.properties
);

-- Immutable failed attempts only. The existing processed job, outbox and
-- per-recipient decisions remain the only proof of successful projection.
CREATE TABLE jiwar.service_notice_attempts (
  org_id text NOT NULL, property_id text NOT NULL,
  reference uuid NOT NULL, version bigint NOT NULL,
  attempt integer NOT NULL CHECK (attempt BETWEEN 1 AND 16),
  policy_revision bigint NOT NULL CHECK (policy_revision BETWEEN 1 AND 9007199254740991),
  review_queue text NOT NULL CHECK (review_queue ~ '^[a-z][a-z0-9_-]{0,47}$'),
  at_ms bigint NOT NULL CHECK (at_ms>=0), deadline_ms bigint NOT NULL CHECK (deadline_ms>=0),
  retry_at_ms bigint,
  reason text NOT NULL CHECK (reason IN ('retryable','exhausted','expired','missing_source','invalid_effect','unsupported')),
  decision text NOT NULL CHECK (decision IN ('deferred','review')),
  CHECK ((decision='deferred')=(reason='retryable')),
  CHECK ((decision='deferred')=(retry_at_ms IS NOT NULL)),
  CHECK (retry_at_ms>at_ms AND retry_at_ms<deadline_ms),
  PRIMARY KEY (org_id,property_id,reference,version,attempt),
  FOREIGN KEY (org_id,property_id,policy_revision) REFERENCES jiwar.service_notice_retry_policy (org_id,property_id,policy_revision),
  FOREIGN KEY (org_id,property_id,reference,version) REFERENCES jiwar.service_notice_jobs
);
ALTER TABLE jiwar.service_notice_retry_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_notice_retry_policy FORCE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_notice_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_notice_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY locate_notice_retry_policy ON jiwar.service_notice_retry_policy FOR ALL TO jiwar_owner
  USING (jiwar.notice_scope(org_id,property_id)) WITH CHECK(false);
CREATE POLICY read_notice_attempt ON jiwar.service_notice_attempts FOR SELECT TO jiwar_owner
  USING (jiwar.notice_scope(org_id,property_id));
CREATE POLICY record_notice_attempt ON jiwar.service_notice_attempts FOR INSERT TO jiwar_owner
  WITH CHECK (jiwar.notice_scope(org_id,property_id));

-- This invoker-only routine is private to the locked projector below. Retain
-- 013's grant/occupancy reauthorization and ordered recipient locks verbatim.
-- A separately bounded age is checked after waiting and again after applying:
-- a failed attempt must not publish *any* tentative heads, effects, or hints.
CREATE FUNCTION jiwar.apply_locked_service_notice(
  job jiwar.service_notice_jobs,src jiwar.service_notice_sources,deadline bigint
) RETURNS TABLE(materialized integer,suppressed integer)
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE
  org text:=job.org_id;
  hotel text:=job.property_id;
  item jiwar.service_notice_effects;
  last_assignment record;
  arrival bigint;
  departure bigint;
  guest_until bigint;
  decided bigint;
  outcome text;
  ordinal bigint;
BEGIN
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
  IF deadline IS NOT NULL AND decided>=deadline THEN
    RAISE EXCEPTION USING ERRCODE='JNR03',MESSAGE='Projection window ended';
  END IF;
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
  IF deadline IS NOT NULL AND floor(extract(epoch FROM clock_timestamp())*1000)::bigint>=deadline THEN
    RAISE EXCEPTION USING ERRCODE='JNR03',MESSAGE='Projection window ended';
  END IF;
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION jiwar.apply_locked_service_notice(jiwar.service_notice_jobs,jiwar.service_notice_sources,bigint) FROM PUBLIC;

-- Preserve the 013 execution-only ABI. One call locks at most one head.
-- A deferred attempt returns no projection; only its failed attempt is
-- committed. Future polls skip it and its successors, not unrelated work.
CREATE OR REPLACE FUNCTION jiwar.project_service_notice()
RETURNS TABLE(materialized integer,suppressed integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  org text:=current_setting('jiwar.org_id',true);
  hotel text:=current_setting('jiwar.property_id',true);
  job jiwar.service_notice_jobs;
  src jiwar.service_notice_sources;
  policy jiwar.service_notice_retry_policy;
  prior_attempt jiwar.service_notice_attempts;
  enabled boolean;
  decided bigint;
  deadline bigint;
  try_no integer;
  backoff bigint;
  next_due bigint;
  why text;
  bad_schema text;
  bad_table text;
  bad_constraint text;
BEGIN
  PERFORM set_config('jiwar.notice_mode','project',true);
  SELECT p.* INTO policy FROM jiwar.service_notice_retry_policy p
    WHERE p.org_id=org AND p.property_id=hotel FOR SHARE;
  enabled:=FOUND;
  IF enabled THEN
    -- A polling relay may sleep longer than the backoff. An eligible retry
    -- must neither jump work already waiting nor yield forever to new arrivals.
    -- Look up at most one indexed attempt per head; no mutable marker on jobs.
    decided:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
    SELECT j.* INTO job FROM jiwar.service_notice_jobs j
      LEFT JOIN LATERAL (
        SELECT a.retry_at_ms FROM jiwar.service_notice_attempts a
          WHERE a.org_id=j.org_id AND a.property_id=j.property_id AND a.reference=j.reference
            AND a.version=j.version ORDER BY a.attempt DESC LIMIT 1
      ) due ON true
      WHERE j.org_id=org AND j.property_id=hotel AND j.phase='pending'
        AND (due.retry_at_ms IS NULL OR due.retry_at_ms<=decided)
        AND NOT EXISTS (SELECT FROM jiwar.service_notice_jobs prior
          WHERE prior.org_id=j.org_id AND prior.property_id=j.property_id AND prior.reference=j.reference
            AND prior.version<j.version AND prior.phase IN ('pending','review'))
      ORDER BY coalesce(due.retry_at_ms,j.created_at_ms),j.reference,j.version
      LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
  ELSE
    -- Preserve the 013 pending index and claim path without touching attempts.
    SELECT j.* INTO job FROM jiwar.service_notice_jobs j
      WHERE j.org_id=org AND j.property_id=hotel AND j.phase='pending'
        AND NOT EXISTS (SELECT FROM jiwar.service_notice_jobs prior
          WHERE prior.org_id=j.org_id AND prior.property_id=j.property_id
            AND prior.reference=j.reference AND prior.version<j.version AND prior.phase='pending')
      ORDER BY j.created_at_ms,j.reference,j.version LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
  END IF;
  IF NOT FOUND THEN PERFORM set_config('jiwar.notice_mode','',true); RETURN; END IF;

  IF enabled THEN
    -- Recheck after claim: another projector may have deferred this head
    -- between our candidate snapshot and locking the unchanged pending row.
    SELECT a.* INTO prior_attempt FROM jiwar.service_notice_attempts a
      WHERE a.org_id=org AND a.property_id=hotel AND a.reference=job.reference AND a.version=job.version
      ORDER BY a.attempt DESC LIMIT 1;
    deadline:=job.created_at_ms+policy.max_age_ms;
    decided:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
    IF prior_attempt.retry_at_ms>decided THEN
      PERFORM set_config('jiwar.notice_mode','',true); RETURN;
    END IF;
    try_no:=coalesce(prior_attempt.attempt,0)+1;
  END IF;
  SELECT s.* INTO src FROM jiwar.service_notice_sources s
    WHERE s.org_id=org AND s.property_id=hotel AND s.reference=job.reference AND s.version=job.version
      AND s.event_id=job.event_id AND s.department_id=job.department_id AND s.created_at_ms=job.created_at_ms;
  IF NOT FOUND THEN
    why:='missing_source';
  ELSIF decided>=deadline THEN
    why:='expired';
  ELSE
    -- The job remains locked outside this subtransaction. Only exact local
    -- refusal classes are disposable; transport, shutdown, schema and
    -- unrelated integrity failures propagate for ordinary rollback.
    BEGIN
      SELECT p.materialized,p.suppressed INTO STRICT materialized,suppressed
        FROM jiwar.apply_locked_service_notice(job,src,deadline) p;
    EXCEPTION
      WHEN SQLSTATE 'JNR01' THEN
        IF NOT enabled THEN RAISE; END IF;
        why:='retryable';
      WHEN SQLSTATE 'JNR02' THEN
        IF NOT enabled THEN RAISE; END IF;
        why:='unsupported';
      WHEN SQLSTATE 'JNR03' THEN
        IF NOT enabled THEN RAISE; END IF;
        why:='expired';
      WHEN check_violation THEN
        GET STACKED DIAGNOSTICS bad_schema=SCHEMA_NAME,bad_table=TABLE_NAME,bad_constraint=CONSTRAINT_NAME;
        IF NOT enabled OR bad_schema IS DISTINCT FROM 'jiwar'
          OR bad_table IS DISTINCT FROM 'service_notice_effects'
          OR bad_constraint IS DISTINCT FROM 'notice_delivery_contract' THEN RAISE; END IF;
        why:='invalid_effect';
    END;
  END IF;
  IF why IS NULL THEN
    PERFORM set_config('jiwar.notice_mode','',true); RETURN NEXT; RETURN;
  END IF;

  decided:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  IF why='retryable' THEN
    IF try_no>=policy.max_attempts THEN
      why:='exhausted';
    ELSE
      -- Integer exponential backoff with bounded jitter, never after cutoff.
      backoff:=least(policy.cap_ms::bigint,policy.base_ms::bigint*(1::bigint<<(try_no-1)));
      next_due:=decided+backoff+floor(random()*(least(backoff,policy.cap_ms-backoff)+1))::bigint;
      IF next_due>=deadline THEN why:='expired'; next_due:=NULL; END IF;
    END IF;
  END IF;
  IF enabled THEN
    INSERT INTO jiwar.service_notice_attempts(org_id,property_id,reference,version,attempt,policy_revision,
      review_queue,at_ms,deadline_ms,retry_at_ms,reason,decision)
      VALUES(org,hotel,job.reference,job.version,try_no,policy.policy_revision,
        policy.review_queue,decided,deadline,next_due,why,CASE WHEN next_due IS NULL THEN 'review' ELSE 'deferred' END);
    IF next_due IS NOT NULL THEN
      PERFORM set_config('jiwar.notice_mode','',true); RETURN;
    END IF;
  END IF;
  UPDATE jiwar.service_notice_effects SET decision='review',decided_at_ms=decided
    WHERE org_id=org AND property_id=hotel AND reference=job.reference AND version=job.version;
  GET DIAGNOSTICS suppressed=ROW_COUNT;
  UPDATE jiwar.service_notice_jobs SET phase='review',processed_at_ms=decided
    WHERE org_id=org AND property_id=hotel AND reference=job.reference AND version=job.version;
  materialized:=0;
  PERFORM set_config('jiwar.notice_mode','',true);
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION jiwar.project_service_notice() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.project_service_notice() TO jiwar_projector;
