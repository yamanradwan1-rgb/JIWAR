-- Immutable delivery facts for confirmed live requests only. Existing
-- synthetic or older receipts are deliberately not guessed or backfilled.
CREATE TABLE jiwar.service_destinations (
  org_id text NOT NULL,
  property_id text NOT NULL,
  reference uuid NOT NULL,
  room_id uuid NOT NULL,
  occupancy integer NOT NULL CHECK (occupancy>0),
  room_label text NOT NULL CHECK (length(room_label) BETWEEN 1 AND 16),
  title_en text NOT NULL CHECK (length(title_en) BETWEEN 1 AND 80),
  title_ar text NOT NULL CHECK (length(title_ar) BETWEEN 1 AND 80),
  PRIMARY KEY (org_id,property_id,reference),
  FOREIGN KEY (org_id,property_id,reference)
    REFERENCES jiwar.service_requests(org_id,property_id,reference),
  FOREIGN KEY (org_id,property_id,room_id)
    REFERENCES jiwar.rooms(org_id,property_id,room_id)
);
ALTER TABLE jiwar.service_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE jiwar.service_destinations FORCE ROW LEVEL SECURITY;
CREATE POLICY destination_guest ON jiwar.service_destinations FOR ALL TO jiwar_runtime
  USING (org_id=current_setting('jiwar.org_id',true)
    AND property_id=current_setting('jiwar.property_id',true)
    AND current_setting('jiwar.department_id',true)=''
    AND EXISTS (SELECT 1 FROM jiwar.service_requests r
      WHERE r.org_id=service_destinations.org_id AND r.property_id=service_destinations.property_id
        AND r.reference=service_destinations.reference
        AND r.stay_id=nullif(current_setting('jiwar.stay_id',true),'')
        AND r.subject_id=nullif(current_setting('jiwar.subject_id',true),'')))
  WITH CHECK (org_id=current_setting('jiwar.org_id',true)
    AND property_id=current_setting('jiwar.property_id',true)
    AND current_setting('jiwar.department_id',true)=''
    AND room_id::text=current_setting('jiwar.visit_room',true)
    AND EXISTS (SELECT 1 FROM jiwar.service_requests r
      WHERE r.org_id=service_destinations.org_id AND r.property_id=service_destinations.property_id
        AND r.reference=service_destinations.reference
        AND r.stay_id=nullif(current_setting('jiwar.stay_id',true),'')
        AND r.subject_id=nullif(current_setting('jiwar.subject_id',true),'')));
GRANT SELECT,INSERT ON jiwar.service_destinations TO jiwar_runtime;
-- 002 already restricts the full tuple. Create the draft in the same
-- transaction as the confirmed request, never on entry or while editing.
GRANT INSERT ON jiwar.service_drafts TO jiwar_runtime;
