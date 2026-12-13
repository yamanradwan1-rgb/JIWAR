-- One handover per verified person/device. The attempt identifier is for the
-- desk, not proof. No room label, bearer, raw proof or guest name is stored.
CREATE TABLE jiwar.guest_handovers (
  org_id text NOT NULL,
  property_id text NOT NULL,
  stay_id uuid NOT NULL,
  attempt_id uuid NOT NULL,
  room_id uuid NOT NULL,
  stay_revision integer NOT NULL CHECK (stay_revision > 0),
  occupancy integer NOT NULL CHECK (occupancy > 0),
  locator_revision integer NOT NULL CHECK (locator_revision > 0),
  issued_at_ms bigint NOT NULL CHECK (issued_at_ms >= 0),
  proof_until_ms bigint NOT NULL,
  stay_until_ms bigint NOT NULL CHECK (stay_until_ms <= 9007199254740991),
  issued_by uuid NOT NULL REFERENCES jiwar.subjects(subject_id),
  issuer_revision bigint NOT NULL CHECK (issuer_revision > 0),
  proof_hash bytea UNIQUE NOT NULL CHECK (octet_length(proof_hash) = 32),
  guest_id uuid UNIQUE REFERENCES jiwar.subjects(subject_id),
  session_hash bytea UNIQUE REFERENCES jiwar.identity_sessions(handle_hash),
  activated_at_ms bigint,
  withdrawn_at_ms bigint,
  withdrawn_by uuid REFERENCES jiwar.subjects(subject_id),
  withdrawal_revision bigint,
  PRIMARY KEY (org_id,property_id,attempt_id),
  FOREIGN KEY (org_id,property_id,stay_id) REFERENCES jiwar.stays(org_id,property_id,stay_id),
  FOREIGN KEY (org_id,property_id,room_id) REFERENCES jiwar.rooms(org_id,property_id,room_id),
  CHECK (issued_at_ms < proof_until_ms AND proof_until_ms <= issued_at_ms + 300000
    AND proof_until_ms <= stay_until_ms),
  CHECK (num_nonnulls(guest_id,session_hash,activated_at_ms) IN (0,3)
    AND (activated_at_ms IS NULL OR activated_at_ms BETWEEN issued_at_ms AND proof_until_ms-1)),
  CHECK (num_nonnulls(withdrawn_at_ms,withdrawn_by,withdrawal_revision) IN (0,3)
    AND (withdrawn_at_ms IS NULL OR (withdrawn_at_ms >= coalesce(activated_at_ms,issued_at_ms)
      AND withdrawal_revision > 0)))
);
CREATE INDEX guest_attempt_by_stay ON jiwar.guest_handovers(org_id,property_id,stay_id);
ALTER TABLE jiwar.guest_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.guest_handovers FORCE ROW LEVEL SECURITY;

-- The trusted server holds current manage_stays and a recent staff assurance.
-- The desk can issue or withdraw, but cannot choose a guest or activate a session.
CREATE POLICY guest_desk ON jiwar.guest_handovers FOR ALL TO jiwar_runtime
  USING (jiwar.reception_scope(org_id,property_id)
    AND NULLIF(current_setting('jiwar.subject_id',true),'') IS NOT NULL
    AND attempt_id::text=current_setting('jiwar.desk_attempt',true))
  WITH CHECK (jiwar.reception_scope(org_id,property_id)
    AND coalesce(withdrawn_by,issued_by)::text=NULLIF(current_setting('jiwar.subject_id',true),'')
    AND attempt_id::text=current_setting('jiwar.desk_attempt',true));
GRANT INSERT(org_id,property_id,stay_id,attempt_id,room_id,stay_revision,occupancy,locator_revision,
  issued_at_ms,proof_until_ms,stay_until_ms,issued_by,issuer_revision,proof_hash),
  SELECT(org_id,property_id,stay_id,attempt_id,withdrawn_at_ms),
  UPDATE(withdrawn_at_ms,withdrawn_by,withdrawal_revision) ON jiwar.guest_handovers TO jiwar_runtime;

-- Only the functions below run as the non-login owner. No general read or
-- update privilege on hotel data for the authenticator, or guest login role.
CREATE POLICY guest_match ON jiwar.guest_handovers FOR ALL TO jiwar_owner
  USING (encode(proof_hash,'hex')=current_setting('jiwar.guest_proof',true)
    OR encode(session_hash,'hex')=current_setting('jiwar.guest_session',true)
    OR (current_setting('jiwar.department_id',true)='reception'
      AND org_id=current_setting('jiwar.org_id',true) AND property_id=current_setting('jiwar.property_id',true)
      AND attempt_id::text=current_setting('jiwar.desk_attempt',true)));
CREATE POLICY guest_stay_lock ON jiwar.stays FOR ALL TO jiwar_owner
  USING (org_id=current_setting('jiwar.visit_org',true)
    AND property_id=current_setting('jiwar.visit_property',true)
    AND stay_id::text=current_setting('jiwar.visit_stay',true)) WITH CHECK (false);
CREATE POLICY guest_room_lock ON jiwar.rooms FOR ALL TO jiwar_owner
  USING (org_id=current_setting('jiwar.visit_org',true)
    AND property_id=current_setting('jiwar.visit_property',true)
    AND room_id::text=current_setting('jiwar.visit_room',true)) WITH CHECK (false);

-- A digest match is only a candidate. All access paths subsequently lock in
-- stay → room → handover → guest session order. Never lock a stale room first.
CREATE FUNCTION jiwar.lock_guest_place(candidate jiwar.guest_handovers)
RETURNS TABLE(starts bigint,ends bigint,sign uuid,sign_version integer)
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  PERFORM set_config('jiwar.visit_org',candidate.org_id,true),
          set_config('jiwar.visit_property',candidate.property_id,true),
          set_config('jiwar.visit_stay',candidate.stay_id::text,true),
          set_config('jiwar.visit_room',candidate.room_id::text,true);
  SELECT s.starts_at_ms,s.ends_at_ms INTO starts,ends FROM jiwar.stays s
    WHERE s.org_id=candidate.org_id AND s.property_id=candidate.property_id
      AND s.stay_id=candidate.stay_id AND s.room_id=candidate.room_id
      AND s.occupancy=candidate.occupancy AND s.state='active' FOR SHARE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT r.locator,r.locator_revision INTO sign,sign_version FROM jiwar.rooms r
    WHERE r.org_id=candidate.org_id AND r.property_id=candidate.property_id
      AND r.room_id=candidate.room_id FOR SHARE;
  IF FOUND THEN RETURN NEXT; END IF;
END $$;

-- Isolated issuer. Consumption, a fresh opaque guest identity, the independent
-- session and the audit link are one statement and therefore one transaction.
CREATE FUNCTION jiwar.activate_guest(
  org text, property text, sign uuid, proof bytea, handle bytea, binding bytea
) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET lock_timeout='1s' AS $$
DECLARE
  h jiwar.guest_handovers;
  live record;
  n bigint;
  expiry bigint;
  person uuid;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname=session_user AND NOT rolsuper AND NOT rolbypassrls
        AND pg_has_role(session_user,'jiwar_authenticator','USAGE'))
    OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('jiwar_owner','jiwar_runtime','jiwar_projector')
        AND pg_has_role(session_user,oid,'MEMBER')) THEN RETURN NULL; END IF;
  PERFORM set_config('jiwar.guest_proof',encode(proof,'hex'),true);
  SELECT * INTO h FROM jiwar.guest_handovers g WHERE g.proof_hash=proof AND g.org_id=org
    AND g.property_id=property AND g.activated_at_ms IS NULL AND g.withdrawn_at_ms IS NULL;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO live FROM jiwar.lock_guest_place(h);
  IF NOT FOUND OR live.sign IS DISTINCT FROM sign OR live.sign_version<>h.locator_revision THEN RETURN NULL; END IF;
  PERFORM 1 FROM jiwar.guest_handovers g WHERE g.proof_hash=proof
    AND g.activated_at_ms IS NULL AND g.withdrawn_at_ms IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  n := floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  IF n < greatest(h.issued_at_ms,live.starts) OR n >= least(h.proof_until_ms,live.ends) THEN RETURN NULL; END IF;
  expiry := least(h.stay_until_ms,live.ends,n+28800000);
  INSERT INTO jiwar.subjects(kind) VALUES ('guest') RETURNING subject_id INTO person;
  INSERT INTO jiwar.identity_bindings(binding_hash,subject_id) VALUES(binding,person);
  INSERT INTO jiwar.identity_sessions(handle_hash,verification_hash,subject_id,binding_hash,subject_version,
    binding_version,audience,assurance,verified_at_ms,issued_at_ms,expires_at_ms)
    VALUES(handle,proof,person,binding,1,1,'guest','single',n,n,expiry);
  UPDATE jiwar.guest_handovers SET guest_id=person,session_hash=handle,activated_at_ms=n
    WHERE proof_hash=proof AND activated_at_ms IS NULL AND withdrawn_at_ms IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Handover not recorded'; END IF;
  RETURN expiry;
END $$;

-- This is the guest authorization read. Session inspection alone cannot
-- establish hotel access. Recheck current time after the final resource lock.
CREATE FUNCTION jiwar.lock_guest_access(handle bytea)
RETURNS TABLE(org_id text,property_id text,stay_id uuid,room_id uuid,occupancy integer,
  subject_id uuid,valid_from_ms bigint,valid_until_ms bigint,checked_at_ms bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  h jiwar.guest_handovers;
  live record;
  auth record;
BEGIN
  PERFORM set_config('jiwar.guest_session',encode(handle,'hex'),true);
  SELECT * INTO h FROM jiwar.guest_handovers g WHERE g.session_hash=handle AND g.withdrawn_at_ms IS NULL;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO live FROM jiwar.lock_guest_place(h);
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM 1 FROM jiwar.guest_handovers g WHERE g.session_hash=handle AND g.withdrawn_at_ms IS NULL FOR SHARE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO auth FROM jiwar.lock_session(handle,'guest');
  IF NOT FOUND OR auth.subject_id IS DISTINCT FROM h.guest_id THEN RETURN; END IF;
  valid_from_ms := greatest(live.starts,h.activated_at_ms);
  valid_until_ms := least(live.ends,h.stay_until_ms,auth.expires_at_ms);
  IF auth.checked_at_ms < valid_from_ms OR auth.checked_at_ms >= valid_until_ms THEN RETURN; END IF;
  RETURN QUERY SELECT h.org_id,h.property_id,h.stay_id,h.room_id,h.occupancy,
    h.guest_id,valid_from_ms,valid_until_ms,auth.checked_at_ms;
END $$;

-- A repeated withdrawal is a read of its previous outcome. Lock the session
-- before the final management decision, without returning its digest.
CREATE FUNCTION jiwar.lock_guest_attempt(stay uuid,attempt uuid)
RETURNS TABLE(room_id uuid,occupancy integer,locator_revision integer,issued_at_ms bigint,
  proof_until_ms bigint,used boolean,withdrawn boolean,session_until_ms bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  h jiwar.guest_handovers;
BEGIN
  SELECT * INTO h FROM jiwar.guest_handovers g
    WHERE g.org_id=current_setting('jiwar.org_id',true) AND g.property_id=current_setting('jiwar.property_id',true)
      AND current_setting('jiwar.department_id',true)='reception' AND current_setting('jiwar.stay_id',true)=''
      AND g.stay_id=stay AND g.attempt_id=attempt AND attempt::text=current_setting('jiwar.desk_attempt',true)
    FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF h.session_hash IS NOT NULL THEN
    PERFORM 1 FROM jiwar.identity_sessions WHERE handle_hash=h.session_hash AND audience='guest' FOR UPDATE;
    SELECT a.expires_at_ms INTO session_until_ms FROM jiwar.lock_session(h.session_hash,'guest') a
      WHERE a.subject_id=h.guest_id;
  END IF;
  RETURN QUERY SELECT h.room_id,h.occupancy,h.locator_revision,h.issued_at_ms,h.proof_until_ms,
    h.activated_at_ms IS NOT NULL,h.withdrawn_at_ms IS NOT NULL,session_until_ms;
END $$;

CREATE FUNCTION jiwar.end_guest_attempt() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF OLD.withdrawn_at_ms IS NOT NULL THEN RAISE EXCEPTION 'Handover already withdrawn'; END IF;
  IF OLD.session_hash IS NOT NULL THEN PERFORM jiwar.close_session(OLD.session_hash,'guest'); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER close_guest AFTER UPDATE OF withdrawn_at_ms ON jiwar.guest_handovers
  FOR EACH ROW EXECUTE FUNCTION jiwar.end_guest_attempt();

REVOKE ALL ON FUNCTION jiwar.lock_guest_place(jiwar.guest_handovers),
  jiwar.activate_guest(text,text,uuid,bytea,bytea,bytea),jiwar.lock_guest_access(bytea),
  jiwar.lock_guest_attempt(uuid,uuid),jiwar.end_guest_attempt() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.activate_guest(text,text,uuid,bytea,bytea,bytea) TO jiwar_authenticator;
GRANT EXECUTE ON FUNCTION jiwar.lock_guest_access(bytea),jiwar.lock_guest_attempt(uuid,uuid) TO jiwar_runtime;
