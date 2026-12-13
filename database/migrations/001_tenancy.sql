-- Owner: tenancy. The independent login layer supplies a resolved scope.
REVOKE ALL ON SCHEMA jiwar FROM PUBLIC;
GRANT USAGE ON SCHEMA jiwar TO jiwar_runtime;

CREATE TABLE jiwar.organizations (
  org_id text PRIMARY KEY CHECK (btrim(org_id) <> '')
);
CREATE TABLE jiwar.properties (
  org_id text NOT NULL REFERENCES jiwar.organizations(org_id),
  property_id text NOT NULL CHECK (btrim(property_id) <> ''),
  timezone text NOT NULL CHECK (btrim(timezone) <> ''),
  PRIMARY KEY (org_id, property_id)
);

ALTER TABLE jiwar.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.organizations FORCE ROW LEVEL SECURITY;
ALTER TABLE jiwar.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.properties FORCE ROW LEVEL SECURITY;

CREATE POLICY visible_property ON jiwar.properties FOR SELECT TO jiwar_runtime
  USING (org_id = NULLIF(current_setting('jiwar.org_id', true), '')
    AND property_id = NULLIF(current_setting('jiwar.property_id', true), '')
    AND NULLIF(current_setting('jiwar.subject_id', true), '') IS NOT NULL
    AND NULLIF(current_setting('jiwar.stay_id', true), '') IS NOT NULL);

GRANT SELECT ON jiwar.properties TO jiwar_runtime;
-- No direct runtime grant on organizations or the migration ledger.
