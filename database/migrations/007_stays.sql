-- W09 reception, scoped by server-selected property. A room locator is public, not a credential.
CREATE TABLE jiwar.rooms (
  org_id text NOT NULL,
  property_id text NOT NULL,
  room_id uuid NOT NULL DEFAULT gen_random_uuid(),
  label text COLLATE "C" NOT NULL CHECK (length(label) BETWEEN 1 AND 16 AND label ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision>0),
  locator uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  locator_revision integer NOT NULL DEFAULT 1 CHECK (locator_revision>0),
  PRIMARY KEY (org_id,property_id,room_id),
  UNIQUE (org_id,property_id,label),
  FOREIGN KEY (org_id,property_id) REFERENCES jiwar.properties
);
CREATE TABLE jiwar.stays (
  org_id text NOT NULL,
  property_id text NOT NULL,
  stay_id uuid NOT NULL DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision>0),
  occupancy integer NOT NULL DEFAULT 1 CHECK (occupancy>0),
  state text NOT NULL CHECK (state IN ('scheduled','active','closed')),
  starts_at_ms bigint NOT NULL CHECK (starts_at_ms>=0),
  ends_at_ms bigint NOT NULL CHECK (ends_at_ms<=253402300799999 AND ends_at_ms>starts_at_ms),
  PRIMARY KEY (org_id,property_id,stay_id),
  FOREIGN KEY (org_id,property_id,room_id) REFERENCES jiwar.rooms
);

-- Conservative reception policy: a named room is held until the stay is explicitly closed or moved.
CREATE UNIQUE INDEX one_open_stay ON jiwar.stays(org_id,property_id,room_id) WHERE state<>'closed';

-- Historical assignment, distinct from the public place code. Visit intervals are half-open.
CREATE TABLE jiwar.stay_visits (
  org_id text NOT NULL,
  property_id text NOT NULL,
  stay_id uuid NOT NULL,
  occupancy integer NOT NULL CHECK (occupancy>0),
  room_id uuid NOT NULL,
  entered_at_ms bigint NOT NULL CHECK (entered_at_ms>=0),
  left_at_ms bigint CHECK (left_at_ms>=entered_at_ms),
  PRIMARY KEY (org_id,property_id,stay_id,occupancy),
  FOREIGN KEY (org_id,property_id,stay_id) REFERENCES jiwar.stays,
  FOREIGN KEY (org_id,property_id,room_id) REFERENCES jiwar.rooms
);
CREATE UNIQUE INDEX one_present_room ON jiwar.stay_visits(org_id,property_id,room_id) WHERE left_at_ms IS NULL;
CREATE UNIQUE INDEX one_present_stay ON jiwar.stay_visits(org_id,property_id,stay_id) WHERE left_at_ms IS NULL;

-- Scope + operation UUID deduplicates across retries. Never persist browser proofs or guest identity.
CREATE TABLE jiwar.reception_events (
  org_id text NOT NULL,
  property_id text NOT NULL,
  operation_id uuid NOT NULL,
  command_hash bytea NOT NULL CHECK (octet_length(command_hash)=32),
  actor_id uuid NOT NULL REFERENCES jiwar.subjects(subject_id),
  grant_revision bigint NOT NULL CHECK (grant_revision>0),
  command text NOT NULL CHECK (command IN ('register','rotate','arrive','check_in','transfer','extend','close')),
  room_id uuid NOT NULL,
  room_revision integer NOT NULL CHECK (room_revision>0),
  destination_id uuid,
  destination_revision integer,
  stay_id uuid,
  stay_revision integer,
  committed_at_ms bigint NOT NULL CHECK (committed_at_ms>=0),
  starts_at_ms bigint,
  ends_at_ms bigint,
  PRIMARY KEY (org_id,property_id,operation_id),
  UNIQUE (org_id,property_id,room_id,room_revision),
  FOREIGN KEY (org_id,property_id,stay_id) REFERENCES jiwar.stays,
  FOREIGN KEY (org_id,property_id,room_id) REFERENCES jiwar.rooms,
  FOREIGN KEY (org_id,property_id,destination_id) REFERENCES jiwar.rooms,
  CHECK (destination_id IS DISTINCT FROM room_id),
  CHECK ((command='transfer')=(destination_id IS NOT NULL) AND (destination_id IS NULL)=(destination_revision IS NULL)),
  CHECK ((command IN ('register','rotate'))=(stay_id IS NULL)),
  CHECK ((stay_id IS NULL)=(stay_revision IS NULL) AND (stay_id IS NULL)=(starts_at_ms IS NULL)
    AND (stay_id IS NULL)=(ends_at_ms IS NULL))
);
CREATE UNIQUE INDEX reception_stay_versions ON jiwar.reception_events(org_id,property_id,stay_id,stay_revision)
  WHERE stay_id IS NOT NULL;

-- No tenant-wide access via a guest scope or another staff department.
CREATE FUNCTION jiwar.reception_scope(o text,p text) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
  SELECT o=current_setting('jiwar.org_id',true) AND p=current_setting('jiwar.property_id',true)
    AND current_setting('jiwar.department_id',true)='reception'
    AND current_setting('jiwar.stay_id',true)=''
    AND EXISTS (SELECT 1 FROM jiwar.staff_grants g
      WHERE g.org_id=o AND g.property_id=p AND g.department_id='reception' AND g.active AND g.can_manage_stays
        AND g.subject_id::text=current_setting('jiwar.subject_id',true))
$$;
REVOKE ALL ON FUNCTION jiwar.reception_scope(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION jiwar.reception_scope(text,text) TO jiwar_runtime;

ALTER TABLE jiwar.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.rooms FORCE ROW LEVEL SECURITY;
ALTER TABLE jiwar.stays ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.stays FORCE ROW LEVEL SECURITY;
ALTER TABLE jiwar.stay_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.stay_visits FORCE ROW LEVEL SECURITY;
ALTER TABLE jiwar.reception_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.reception_events FORCE ROW LEVEL SECURITY;

CREATE POLICY manage_rooms ON jiwar.rooms TO jiwar_runtime USING (jiwar.reception_scope(org_id,property_id));
CREATE POLICY manage_stays ON jiwar.stays TO jiwar_runtime USING (jiwar.reception_scope(org_id,property_id));
CREATE POLICY read_visits ON jiwar.stay_visits FOR SELECT TO jiwar_runtime USING (jiwar.reception_scope(org_id,property_id));
CREATE POLICY enter_room ON jiwar.stay_visits FOR INSERT TO jiwar_runtime
  WITH CHECK (jiwar.reception_scope(org_id,property_id) AND left_at_ms IS NULL);
CREATE POLICY leave_room ON jiwar.stay_visits FOR UPDATE TO jiwar_runtime
  USING (jiwar.reception_scope(org_id,property_id) AND left_at_ms IS NULL)
  WITH CHECK (jiwar.reception_scope(org_id,property_id) AND left_at_ms IS NOT NULL);
CREATE POLICY reception_history ON jiwar.reception_events FOR SELECT TO jiwar_runtime
  USING (jiwar.reception_scope(org_id,property_id));
CREATE POLICY reception_audit ON jiwar.reception_events FOR INSERT TO jiwar_runtime
  WITH CHECK (jiwar.reception_scope(org_id,property_id) AND actor_id::text=current_setting('jiwar.subject_id',true));

GRANT SELECT,INSERT,UPDATE (revision,locator,locator_revision) ON jiwar.rooms TO jiwar_runtime;
GRANT SELECT,INSERT,UPDATE (room_id,revision,occupancy,state,ends_at_ms) ON jiwar.stays TO jiwar_runtime;
GRANT SELECT,INSERT,UPDATE (left_at_ms) ON jiwar.stay_visits TO jiwar_runtime;
GRANT SELECT,INSERT ON jiwar.reception_events TO jiwar_runtime;
