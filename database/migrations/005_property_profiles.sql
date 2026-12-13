-- Approved profiles are immutable. Restoring creates an additional revision.
-- The durable background work is the difference between latest and projected.
CREATE TABLE jiwar.property_revisions (
  org_id text NOT NULL,
  property_id text NOT NULL,
  revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
  source_revision bigint CHECK (source_revision > 0 AND source_revision < revision),
  refresh_id uuid NOT NULL DEFAULT gen_random_uuid(),
  profile jsonb NOT NULL CHECK (jsonb_typeof(profile)='object'),
  actor_id uuid NOT NULL REFERENCES jiwar.subjects(subject_id),
  grant_revision bigint NOT NULL CHECK (grant_revision > 0),
  approved_at_ms bigint NOT NULL,
  PRIMARY KEY (org_id,property_id,revision),
  UNIQUE (org_id,property_id,refresh_id),
  FOREIGN KEY (org_id,property_id) REFERENCES jiwar.properties(org_id,property_id),
  FOREIGN KEY (org_id,property_id,source_revision)
    REFERENCES jiwar.property_revisions(org_id,property_id,revision)
);

-- Keep one pointer, never a second independently writable content blob.
CREATE TABLE jiwar.property_publications (
  org_id text NOT NULL,
  property_id text NOT NULL,
  revision bigint NOT NULL,
  PRIMARY KEY (org_id,property_id),
  FOREIGN KEY (org_id,property_id,revision)
    REFERENCES jiwar.property_revisions(org_id,property_id,revision)
);
ALTER TABLE jiwar.property_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.property_revisions FORCE ROW LEVEL SECURITY;
ALTER TABLE jiwar.property_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.property_publications FORCE ROW LEVEL SECURITY;

CREATE POLICY office_read ON jiwar.property_revisions FOR SELECT TO jiwar_runtime
  USING (org_id = NULLIF(current_setting('jiwar.org_id',true),'')
    AND property_id = NULLIF(current_setting('jiwar.property_id',true),'')
    AND current_setting('jiwar.department_id',true)='office'
    AND current_setting('jiwar.stay_id',true)=''
    AND NULLIF(current_setting('jiwar.subject_id',true),'') IS NOT NULL);
CREATE POLICY office_append ON jiwar.property_revisions FOR INSERT TO jiwar_runtime
  WITH CHECK (org_id = NULLIF(current_setting('jiwar.org_id',true),'')
    AND property_id = NULLIF(current_setting('jiwar.property_id',true),'')
    AND current_setting('jiwar.department_id',true)='office'
    AND current_setting('jiwar.stay_id',true)=''
    AND actor_id::text = NULLIF(current_setting('jiwar.subject_id',true),''));
CREATE POLICY office_read ON jiwar.property_publications FOR SELECT TO jiwar_runtime
  USING (org_id = NULLIF(current_setting('jiwar.org_id',true),'')
    AND property_id = NULLIF(current_setting('jiwar.property_id',true),'')
    AND current_setting('jiwar.department_id',true)='office'
    AND current_setting('jiwar.stay_id',true)=''
    AND NULLIF(current_setting('jiwar.subject_id',true),'') IS NOT NULL);

CREATE POLICY project_source ON jiwar.property_revisions FOR SELECT TO jiwar_projector
  USING (org_id = NULLIF(current_setting('jiwar.org_id',true),'')
    AND property_id = NULLIF(current_setting('jiwar.property_id',true),''));
CREATE POLICY project_destination ON jiwar.property_publications FOR ALL TO jiwar_projector
  USING (org_id = NULLIF(current_setting('jiwar.org_id',true),'')
    AND property_id = NULLIF(current_setting('jiwar.property_id',true),''));

GRANT SELECT, INSERT ON jiwar.property_revisions TO jiwar_runtime;
GRANT SELECT ON jiwar.property_publications TO jiwar_runtime;
GRANT USAGE ON SCHEMA jiwar TO jiwar_projector;
GRANT SELECT (org_id,property_id,revision,refresh_id) ON jiwar.property_revisions TO jiwar_projector;
GRANT SELECT, INSERT, UPDATE (revision) ON jiwar.property_publications TO jiwar_projector;

-- Internal effective page, not anonymously readable. Guest eligibility is separate.
CREATE VIEW jiwar.property_pages WITH (security_invoker=true) AS
  SELECT r.org_id,r.property_id,r.revision,r.profile
  FROM jiwar.property_publications p
  JOIN jiwar.property_revisions r USING (org_id,property_id,revision);
GRANT SELECT ON jiwar.property_pages TO jiwar_runtime;
