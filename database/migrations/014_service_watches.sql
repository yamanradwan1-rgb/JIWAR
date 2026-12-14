-- Short-lived witnesses for already-authorized watchers only. Nothing here
-- grants access or records a receipt. The durable high-water mark is in 013.
CREATE TABLE jiwar.service_notice_wakes (
  org_id text NOT NULL, property_id text NOT NULL,
  bucket bytea NOT NULL CHECK (octet_length(bucket)=32), expires_at timestamptz NOT NULL,
  PRIMARY KEY (org_id,property_id,bucket),
  FOREIGN KEY (org_id,property_id) REFERENCES jiwar.properties
);
CREATE INDEX service_wake_expiry ON jiwar.service_notice_wakes(org_id,property_id,expires_at,bucket);
ALTER TABLE jiwar.service_notice_wakes ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_notice_wakes FORCE ROW LEVEL SECURITY;
CREATE POLICY wake_internal ON jiwar.service_notice_wakes TO jiwar_owner
  USING (jiwar.notice_scope(org_id,property_id));

-- Repeated readers observe the same match. Prune only expired witnesses;
-- skip locked rows and bound work on a busy property or after a long pause.
CREATE FUNCTION jiwar.changed_notice_buckets(keys bytea[])
RETURNS SETOF bytea LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  org text:=nullif(current_setting('jiwar.org_id',true),'');
  hotel text:=nullif(current_setting('jiwar.property_id',true),'');
  checked timestamptz:=clock_timestamp();
BEGIN
  IF org IS NULL OR hotel IS NULL OR keys IS NULL OR cardinality(keys)>256
      OR array_ndims(keys)>1 OR EXISTS (SELECT FROM unnest(keys) k WHERE octet_length(k) IS DISTINCT FROM 32) THEN
    RAISE EXCEPTION 'Invalid notice scan';
  END IF;
  PERFORM set_config('jiwar.notice_mode','project',true);
  WITH expired AS (
    SELECT w.bucket FROM jiwar.service_notice_wakes w
    WHERE w.org_id=org AND w.property_id=hotel AND w.expires_at<=checked
    ORDER BY w.expires_at,w.bucket LIMIT 128 FOR UPDATE SKIP LOCKED
  )
  DELETE FROM jiwar.service_notice_wakes w USING expired
    WHERE w.org_id=org AND w.property_id=hotel AND w.bucket=expired.bucket;
  IF cardinality(keys)>0 THEN
    RETURN QUERY SELECT w.bucket FROM jiwar.service_notice_wakes w
      WHERE w.org_id=org AND w.property_id=hotel AND w.bucket=ANY(keys) AND w.expires_at>checked;
  END IF;
  PERFORM set_config('jiwar.notice_mode','',true);
END $$;
REVOKE ALL ON FUNCTION jiwar.changed_notice_buckets(bytea[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.changed_notice_buckets(bytea[]) TO jiwar_projector;

-- Match the *previous* value returned by read_service_notices, before its
-- successor becomes visible. The origin also exists without a head row.
-- There is no network call, subscriber or delivery acknowledgement here.
CREATE FUNCTION jiwar.capture_service_wake()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  prior uuid;
BEGIN
  IF TG_OP='INSERT' THEN
    -- A suppressed candidate can allocate an empty stream. Its cursor
    -- has not changed. A first departure reset, by contrast, supersedes it.
    IF NEW.reset_token IS NULL AND NEW.last_position=0 THEN RETURN NULL; END IF;
  ELSE
    IF OLD.last_position=NEW.last_position AND OLD.reset_token IS NOT DISTINCT FROM NEW.reset_token THEN
      RETURN NULL;
    END IF;
    IF OLD.last_position=OLD.reset_position THEN
      prior:=OLD.reset_token;
    ELSIF OLD.last_position>0 THEN
      SELECT e.cursor_token INTO STRICT prior FROM jiwar.service_notice_effects e
        WHERE e.org_id=OLD.org_id AND e.property_id=OLD.property_id AND e.topic=OLD.topic
          AND e.subject_id=OLD.subject_id AND e.subject_version=OLD.subject_version
          AND e.authority=OLD.authority AND e.position=OLD.last_position;
    END IF;
  END IF;
  IF prior IS NULL THEN
    prior:=left(encode(sha256(convert_to(jsonb_build_array('initial',NEW.org_id,NEW.property_id,NEW.topic,
      NEW.subject_id,NEW.subject_version,NEW.authority)::text,'UTF8')),'hex'),32)::uuid;
  END IF;
  INSERT INTO jiwar.service_notice_wakes(org_id,property_id,bucket,expires_at)
    VALUES(NEW.org_id,NEW.property_id,sha256(convert_to('jiwar:service-wake:v1:'||prior::text,'UTF8')),
      clock_timestamp()+interval '5 minutes')
    ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION jiwar.capture_service_wake() FROM PUBLIC;
CREATE TRIGGER service_wake AFTER INSERT OR UPDATE OF last_position,reset_token
  ON jiwar.service_notice_streams FOR EACH ROW EXECUTE FUNCTION jiwar.capture_service_wake();
