-- Identity is global, not a hotel grant. Only the migrator may provision identities.
-- No login role gets direct read or write access to these relations.
CREATE TABLE jiwar.subjects (
  subject_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('staff','guest')),
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  changed_at_ms bigint NOT NULL DEFAULT 0
);
CREATE TABLE jiwar.identity_bindings (
  binding_hash bytea PRIMARY KEY CHECK (octet_length(binding_hash) = 32),
  subject_id uuid NOT NULL REFERENCES jiwar.subjects,
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  changed_at_ms bigint NOT NULL DEFAULT 0,
  UNIQUE(binding_hash,subject_id)
);
CREATE TABLE jiwar.identity_sessions (
  handle_hash bytea PRIMARY KEY CHECK (octet_length(handle_hash) = 32),
  verification_hash bytea NOT NULL UNIQUE CHECK (octet_length(verification_hash) = 32),
  subject_id uuid NOT NULL,
  binding_hash bytea NOT NULL,
  subject_version bigint NOT NULL,
  binding_version bigint NOT NULL,
  audience text NOT NULL CHECK (audience IN ('staff','guest')),
  assurance text NOT NULL CHECK (assurance IN ('single','mfa')),
  verified_at_ms bigint NOT NULL,
  issued_at_ms bigint NOT NULL,
  expires_at_ms bigint NOT NULL CHECK (expires_at_ms > verified_at_ms),
  revoked_at_ms bigint,
  FOREIGN KEY(binding_hash,subject_id) REFERENCES jiwar.identity_bindings(binding_hash,subject_id)
);
CREATE INDEX identity_sessions_subject ON jiwar.identity_sessions(subject_id);
CREATE INDEX identity_sessions_expiry ON jiwar.identity_sessions(expires_at_ms);

-- A global withdrawal remains effective for old sessions even after reactivation.
CREATE FUNCTION jiwar.rotate_identity_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  NEW.version := OLD.version + 1;
  NEW.changed_at_ms := floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  RETURN NEW;
END $$;
CREATE TRIGGER changed_subject BEFORE UPDATE OF active,kind ON jiwar.subjects
  FOR EACH ROW EXECUTE FUNCTION jiwar.rotate_identity_version();
CREATE TRIGGER changed_binding BEFORE UPDATE OF active,subject_id ON jiwar.identity_bindings
  FOR EACH ROW EXECUTE FUNCTION jiwar.rotate_identity_version();

-- Only the isolated authenticator may consume a verified, short-lived assertion.
-- Raw credentials, provider identifiers and bearer handles never reach these tables.
CREATE FUNCTION jiwar.issue_staff_session(
  binding bytea, verification bytea, handle bytea, level text, verified bigint, expiry bigint
) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog SET lock_timeout = '1s' AS $$
DECLARE
  principal record;
  n bigint;
  ending bigint;
BEGIN
  SELECT s.subject_id, s.version AS sv, b.version AS bv,
         greatest(s.changed_at_ms,b.changed_at_ms) AS changed
    INTO principal FROM jiwar.identity_bindings b JOIN jiwar.subjects s USING(subject_id)
    WHERE b.binding_hash=binding AND b.active AND s.active AND s.kind='staff'
    FOR SHARE OF s,b;
  IF NOT FOUND THEN RETURN NULL; END IF;
  n := floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  -- Equal millisecond timestamps do not establish proof after a local withdrawal.
  IF verified IS NULL OR expiry IS NULL OR verified > n OR verified < n-300000
      OR verified <= principal.changed OR expiry <= n THEN RETURN NULL; END IF;
  ending := least(expiry,verified+28800000);
  INSERT INTO jiwar.identity_sessions (
    handle_hash,verification_hash,subject_id,binding_hash,subject_version,binding_version,
    audience,assurance,verified_at_ms,issued_at_ms,expires_at_ms
  ) VALUES (handle,verification,principal.subject_id,binding,principal.sv,principal.bv,
    'staff',level,verified,n,ending)
    ON CONFLICT(verification_hash) DO NOTHING;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN ending;
END $$;

-- The caller holds the lock through the protected action, not a second transaction.
CREATE FUNCTION jiwar.lock_session(handle bytea, expected text)
RETURNS TABLE(subject_id uuid, assurance text, verified_at_ms bigint, expires_at_ms bigint, checked_at_ms bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  SELECT s.subject_id, r.assurance,r.verified_at_ms,r.expires_at_ms
    INTO subject_id,assurance,verified_at_ms,expires_at_ms
    FROM jiwar.identity_sessions r
    JOIN jiwar.identity_bindings b ON (r.binding_hash,r.subject_id)=(b.binding_hash,b.subject_id)
    JOIN jiwar.subjects s ON s.subject_id=r.subject_id
    WHERE r.handle_hash=handle AND r.audience=expected AND r.revoked_at_ms IS NULL
      AND b.active AND s.active AND s.kind=expected
      AND r.binding_version=b.version AND r.subject_version=s.version
    FOR SHARE OF r,b,s;
  IF NOT FOUND THEN RETURN; END IF;
  checked_at_ms := floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  IF checked_at_ms >= expires_at_ms OR checked_at_ms < verified_at_ms THEN RETURN; END IF;
  RETURN NEXT;
END $$;

CREATE FUNCTION jiwar.close_session(handle bytea,expected text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE jiwar.identity_sessions
    SET revoked_at_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint
    WHERE handle_hash=handle AND audience=expected AND revoked_at_ms IS NULL
$$;

-- Only for the checked staff member and a target already identified by local
-- department grants. This check is not a source of hotel or department authority.
CREATE FUNCTION jiwar.active_staff(ids uuid[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor text := nullif(current_setting('jiwar.subject_id',true),'');
  target text := nullif(current_setting('jiwar.target_id',true),'');
  n int;
BEGIN
  IF actor IS NULL OR cardinality(ids) NOT BETWEEN 1 AND 2
    OR NOT(actor::uuid=ANY(ids))
    OR EXISTS(SELECT FROM unnest(ids) AS i WHERE i::text<>actor AND i::text IS DISTINCT FROM target)
    THEN RETURN false; END IF;
  SELECT count(*) INTO n FROM (
    SELECT s.subject_id FROM jiwar.subjects s
    WHERE s.subject_id=ANY(ids) AND s.active AND s.kind='staff'
    ORDER BY s.subject_id FOR SHARE
  ) AS locked;
  RETURN n=cardinality(ids);
END $$;

REVOKE ALL ON FUNCTION jiwar.issue_staff_session(bytea,bytea,bytea,text,bigint,bigint),
  jiwar.lock_session(bytea,text),jiwar.close_session(bytea,text),jiwar.active_staff(uuid[]),
  jiwar.rotate_identity_version() FROM PUBLIC;
GRANT USAGE ON SCHEMA jiwar TO jiwar_authenticator;
GRANT EXECUTE ON FUNCTION jiwar.issue_staff_session(bytea,bytea,bytea,text,bigint,bigint) TO jiwar_authenticator;
GRANT EXECUTE ON FUNCTION jiwar.lock_session(bytea,text),jiwar.close_session(bytea,text),
  jiwar.active_staff(uuid[]) TO jiwar_runtime;
