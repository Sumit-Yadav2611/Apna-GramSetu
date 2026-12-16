CREATE EXTENSION IF NOT EXISTS postgis;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS location_geo geography(Point,4326)
 GENERATED ALWAYS AS (CASE WHEN lat IS NULL OR lng IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(lng, lat),4326)::geography END) STORED;
CREATE INDEX IF NOT EXISTS complaints_geo_idx ON complaints USING GIST (location_geo);
