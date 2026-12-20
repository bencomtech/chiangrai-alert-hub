CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  line_user_id text UNIQUE NOT NULL,
  display_name text NOT NULL,
  picture_url text,
  role text NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'officer', 'admin')),
  subdistrict text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS incident_code_seq START 1;

CREATE TABLE IF NOT EXISTS incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL DEFAULT ('INC-' || lpad(nextval('incident_code_seq')::text, 5, '0')),
  type text NOT NULL CHECK (type IN ('hotspot', 'water_quality', 'flood')),
  title text NOT NULL,
  subdistrict text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  risk_level text NOT NULL CHECK (risk_level IN ('low', 'medium', 'high')),
  source text NOT NULL,
  source_ref text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'resolved')),
  description text NOT NULL DEFAULT '',
  reported_by uuid REFERENCES users(id),
  assigned_to uuid REFERENCES users(id),
  reported_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  resolved_at timestamptz,
  evidence_file text
);
CREATE INDEX IF NOT EXISTS incidents_status_idx ON incidents (status);
CREATE INDEX IF NOT EXISTS incidents_subdistrict_idx ON incidents (subdistrict);

-- Audit log of every state change, with location and evidence
CREATE TABLE IF NOT EXISTS incident_events (
  id bigserial PRIMARY KEY,
  incident_id uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id),
  action text NOT NULL CHECK (action IN ('created', 'accepted', 'resolved')),
  note text,
  lat double precision,
  lng double precision,
  evidence_file text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Latest reading per external station (air quality, river level)
CREATE TABLE IF NOT EXISTS readings (
  kind text NOT NULL CHECK (kind IN ('pm25', 'water_level')),
  station_id text NOT NULL,
  name text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  value double precision,
  level text NOT NULL CHECK (level IN ('low', 'medium', 'high')),
  observed_at timestamptz NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, station_id)
);

-- Drinking-water status per subdistrict, maintained by administrators
CREATE TABLE IF NOT EXISTS water_status (
  subdistrict text PRIMARY KEY,
  level text NOT NULL CHECK (level IN ('low', 'medium', 'high')),
  note text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ingest_runs (
  source text PRIMARY KEY,
  last_run_at timestamptz NOT NULL,
  ok boolean NOT NULL,
  message text
);

-- Arsenic results per river station and PCD sampling round, parsed from PCD regional office
-- reports. Values stay as published text ("<0.010" = below detection limit); NULL = not sampled.
DROP TABLE IF EXISTS river_quality;
CREATE TABLE IF NOT EXISTS river_arsenic (
  station_id text NOT NULL,
  round integer NOT NULL,
  river text NOT NULL,
  location text NOT NULL,
  sample_month text NOT NULL,
  value text,
  report_date date,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (station_id, round)
);

-- Evidence photos live in Postgres so the app needs no persistent disk (serverless-friendly)
CREATE TABLE IF NOT EXISTS uploads (
  name text PRIMARY KEY,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Province-wide support: every incident / water status belongs to a district (อำเภอ).
-- Rows created while the pilot covered only Mae Suai are backfilled with that district.
ALTER TABLE users ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE water_status ADD COLUMN IF NOT EXISTS district text;
UPDATE incidents SET district = 'แม่สรวย' WHERE district IS NULL;
UPDATE water_status SET district = 'แม่สรวย' WHERE district IS NULL;
UPDATE users SET district = 'แม่สรวย' WHERE district IS NULL AND subdistrict IS NOT NULL;
ALTER TABLE incidents ALTER COLUMN district SET NOT NULL;
ALTER TABLE water_status ALTER COLUMN district SET NOT NULL;
CREATE INDEX IF NOT EXISTS incidents_district_idx ON incidents (district, subdistrict);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'water_status'::regclass AND contype = 'p' AND conname = 'water_status_pkey'
      AND array_length(conkey, 1) = 1
  ) THEN
    ALTER TABLE water_status DROP CONSTRAINT water_status_pkey;
    ALTER TABLE water_status ADD PRIMARY KEY (district, subdistrict);
  END IF;
END $$;

-- Officers can cover several areas. subdistrict '' means the whole district.
CREATE TABLE IF NOT EXISTS user_areas (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  district text NOT NULL,
  subdistrict text NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, district, subdistrict)
);
INSERT INTO user_areas (user_id, district, subdistrict)
  SELECT id, district, COALESCE(subdistrict, '') FROM users WHERE district IS NOT NULL
  ON CONFLICT DO NOTHING;
UPDATE users SET district = NULL, subdistrict = NULL WHERE district IS NOT NULL;

-- Keep the reporter's photo (evidence_file) separate from the officer's closing photo.
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS resolution_file text;
UPDATE incidents i SET
  resolution_file = i.evidence_file,
  evidence_file = (SELECT e.evidence_file FROM incident_events e WHERE e.incident_id = i.id AND e.action = 'created' LIMIT 1)
WHERE i.status = 'resolved' AND i.resolution_file IS NULL AND i.evidence_file IS NOT NULL
  AND EXISTS (SELECT 1 FROM incident_events e WHERE e.incident_id = i.id AND e.action = 'resolved' AND e.evidence_file = i.evidence_file);
