-- =====================================================================
-- Smart Bike Rental App - Milestone 3
-- 04_milestone3_migration.sql
--
-- Brings the Milestone 2 schema up to what the Milestone 3 REST API
-- needs. Run it once, after 01, 02 and 03, on the same database.
--
-- The Milestone 2 design is kept; this script only ADDS what the new
-- endpoints require and relaxes the constraints that assumed a rental
-- always starts and ends in a dock.
--
-- Summary of changes
--   users          + email, full_name           (register and login use email)
--   bikes          + lock_state, station_id, model, type; lat/lng renamed
--   stations       + capacity
--   rentals        + start_station_id, end_station_id, distance_km,
--                    co2_saved_g, calories_burned
--   qr_codes       new table (one active QR payload per bike)
--   damage_reports status values become OPEN / RESOLVED
--   statuses       bike status values become uppercase
--   views          the 02 reporting views are dropped and rebuilt, because
--                  PostgreSQL will not change the type of a column a view
--                  depends on, and their bike status literals were lowercase
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 0. Drop the reporting views from 02_constraints_indexes.sql
--
-- PostgreSQL refuses "ALTER COLUMN ... TYPE" on a column a view reads
-- ("cannot alter type of a column used by a view or rule"), and section 7
-- below converts rentals.unlocked_at and rentals.docked_at, which
-- rider_ride_history reads. The views are rebuilt in section 9, adapted to
-- the Milestone 3 columns.
--
-- IF EXISTS so this migration also runs on a database whose 02 script did
-- not create the views.
-- ---------------------------------------------------------------------
DROP VIEW IF EXISTS station_availability;
DROP VIEW IF EXISTS rider_ride_history;
DROP VIEW IF EXISTS riders_blocked_for_unpaid;
DROP VIEW IF EXISTS rider_membership_check;

-- ---------------------------------------------------------------------
-- 1. users : the API registers and logs in by email
-- ---------------------------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS email     VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(100);

-- Existing seed rows have no email yet; give them one so the NOT NULL
-- and UNIQUE constraints below can be applied.
UPDATE users SET email     = username || '@student.giu-uni.de' WHERE email     IS NULL;
UPDATE users SET full_name = INITCAP(REPLACE(username, '_', ' ')) WHERE full_name IS NULL;

ALTER TABLE users ALTER COLUMN email     SET NOT NULL;
ALTER TABLE users ALTER COLUMN full_name SET NOT NULL;

DO $$ BEGIN
    ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email);
EXCEPTION WHEN duplicate_table THEN NULL;
END $$;

-- Registration asks only for name, email and password, so the Milestone 2
-- username and phone number become optional (PATCH /api/users/me sets them).
ALTER TABLE users ALTER COLUMN username     DROP NOT NULL;
ALTER TABLE users ALTER COLUMN phone_number DROP NOT NULL;

-- ---------------------------------------------------------------------
-- 2. stations : the occupancy query reads capacity directly
--    Capacity is the number of docks the station has.
-- ---------------------------------------------------------------------
ALTER TABLE stations ADD COLUMN IF NOT EXISTS capacity INT;

UPDATE stations s
SET    capacity = (SELECT COUNT(*) FROM docks d WHERE d.station_id = s.station_id)
WHERE  s.capacity IS NULL;

ALTER TABLE stations ALTER COLUMN capacity SET DEFAULT 0;
ALTER TABLE stations ALTER COLUMN capacity SET NOT NULL;

DO $$ BEGIN
    ALTER TABLE stations ADD CONSTRAINT stations_capacity_check CHECK (capacity >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------
-- 3. bikes : smart lock, direct station link, descriptive columns
-- ---------------------------------------------------------------------

-- 3a. lat / lng : the brief's endpoints use these names.
DO $$ BEGIN
    ALTER TABLE bikes RENAME COLUMN current_latitude  TO lat;
EXCEPTION WHEN undefined_column THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE bikes RENAME COLUMN current_longitude TO lng;
EXCEPTION WHEN undefined_column THEN NULL;
END $$;

-- 3b. The smart lock state, read by the lock device.
ALTER TABLE bikes ADD COLUMN IF NOT EXISTS lock_state VARCHAR(10) NOT NULL DEFAULT 'LOCKED';

DO $$ BEGIN
    ALTER TABLE bikes ADD CONSTRAINT bikes_lock_state_check
        CHECK (lock_state IN ('LOCKED', 'UNLOCKED'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3c. A bike parked at a station. Milestone 2 reached the station through
--     docks; the API also needs the station directly, so both are kept and
--     station_id is filled from the bike's dock.
ALTER TABLE bikes ADD COLUMN IF NOT EXISTS station_id INT REFERENCES stations(station_id) ON DELETE SET NULL;
ALTER TABLE bikes ADD COLUMN IF NOT EXISTS model      VARCHAR(50);
ALTER TABLE bikes ADD COLUMN IF NOT EXISTS type       VARCHAR(20) NOT NULL DEFAULT 'CITY';

DO $$ BEGIN
    ALTER TABLE bikes ADD CONSTRAINT bikes_type_check
        CHECK (type IN ('CITY', 'ELECTRIC', 'CARGO'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

UPDATE bikes b
SET    station_id = d.station_id
FROM   docks d
WHERE  b.dock_id = d.dock_id AND b.station_id IS NULL;

-- 3d. Status values become uppercase, matching the API responses.
ALTER TABLE bikes DROP CONSTRAINT IF EXISTS bikes_status_check;

UPDATE bikes SET status = CASE status
    WHEN 'available'      THEN 'AVAILABLE'
    WHEN 'reserved'       THEN 'RESERVED'
    WHEN 'in_use'         THEN 'RENTED'
    WHEN 'out_of_service' THEN 'MAINTENANCE'
    ELSE UPPER(status)
END;

ALTER TABLE bikes ALTER COLUMN status SET DEFAULT 'AVAILABLE';
ALTER TABLE bikes ADD CONSTRAINT bikes_status_check
    CHECK (status IN ('AVAILABLE', 'RESERVED', 'RENTED', 'MAINTENANCE'));

-- A bike that is out on a ride is unlocked and attached to no station.
DO $$ BEGIN
    ALTER TABLE bikes ADD CONSTRAINT bikes_rented_has_no_station
        CHECK (status <> 'RENTED' OR station_id IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------
-- 4. qr_codes : one scannable payload per bike
--    Milestone 2 kept a single qr_code column on bikes. A table lets a
--    payload be deactivated and replaced without losing the history, and
--    stores the PNG data URL produced by the `qrcode` package.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS qr_codes (
    qr_id       SERIAL       PRIMARY KEY,
    -- CASCADE: a QR code is meaningless once its bike is gone.
    bike_id     INT          NOT NULL
                REFERENCES bikes(bike_id) ON DELETE CASCADE,
    payload     VARCHAR(100) NOT NULL UNIQUE,
    qr_data_url TEXT,
    is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- At most one active payload per bike.
CREATE UNIQUE INDEX IF NOT EXISTS uq_qr_codes_one_active_per_bike
    ON qr_codes (bike_id) WHERE is_active;

-- Carry the Milestone 2 bikes.qr_code values over as the first payloads.
INSERT INTO qr_codes (bike_id, payload)
SELECT b.bike_id, b.qr_code
FROM   bikes b
WHERE  NOT EXISTS (SELECT 1 FROM qr_codes q WHERE q.bike_id = b.bike_id);

-- ---------------------------------------------------------------------
-- 5. rentals : stations at both ends, plus the sustainability figures
-- ---------------------------------------------------------------------
ALTER TABLE rentals ADD COLUMN IF NOT EXISTS start_station_id INT REFERENCES stations(station_id) ON DELETE SET NULL;
ALTER TABLE rentals ADD COLUMN IF NOT EXISTS end_station_id   INT REFERENCES stations(station_id) ON DELETE SET NULL;
ALTER TABLE rentals ADD COLUMN IF NOT EXISTS distance_km      NUMERIC(8,2) CHECK (distance_km     >= 0);
ALTER TABLE rentals ADD COLUMN IF NOT EXISTS co2_saved_g      NUMERIC(10,2) CHECK (co2_saved_g     >= 0);
ALTER TABLE rentals ADD COLUMN IF NOT EXISTS calories_burned  NUMERIC(10,2) CHECK (calories_burned >= 0);

-- Fill the new station columns for the Milestone 2 seed rentals.
UPDATE rentals r SET start_station_id = d.station_id
FROM docks d WHERE r.start_dock_id = d.dock_id AND r.start_station_id IS NULL;
UPDATE rentals r SET end_station_id = d.station_id
FROM docks d WHERE r.end_dock_id = d.dock_id AND r.end_station_id IS NULL;

-- A rental now starts when the lock opens, so the bike is in no dock:
-- the dock columns become optional and the station columns carry the trip.
ALTER TABLE rentals ALTER COLUMN start_dock_id   DROP NOT NULL;
ALTER TABLE rentals ALTER COLUMN pricing_rule_id DROP NOT NULL;

-- Replace the Milestone 2 "finished rental" rule, which required a dock
-- and a cost, with one written in terms of stations.
ALTER TABLE rentals DROP CONSTRAINT IF EXISTS rentals_check1;
ALTER TABLE rentals DROP CONSTRAINT IF EXISTS rentals_check2;

DO $$ BEGIN
    ALTER TABLE rentals ADD CONSTRAINT rentals_finished_consistently CHECK (
        (docked_at IS NULL     AND end_station_id IS NULL     AND payment_status = 'pending')
     OR (docked_at IS NOT NULL AND end_station_id IS NOT NULL
                               AND payment_status IN ('paid', 'unpaid'))
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------
-- 6. damage_reports : the API reports OPEN or RESOLVED
-- ---------------------------------------------------------------------
ALTER TABLE damage_reports DROP CONSTRAINT IF EXISTS damage_reports_status_check;
ALTER TABLE damage_reports DROP CONSTRAINT IF EXISTS damage_reports_check;
ALTER TABLE damage_reports DROP CONSTRAINT IF EXISTS damage_reports_check1;

UPDATE damage_reports SET status = CASE status
    WHEN 'open' THEN 'OPEN'
    ELSE 'RESOLVED'
END;

ALTER TABLE damage_reports ALTER COLUMN status SET DEFAULT 'OPEN';
ALTER TABLE damage_reports ADD CONSTRAINT damage_reports_status_check
    CHECK (status IN ('OPEN', 'RESOLVED'));

-- The rider submits a description; a photo is optional in the API.
ALTER TABLE damage_reports ALTER COLUMN photo_url DROP NOT NULL;

DO $$ BEGIN
    ALTER TABLE damage_reports ADD CONSTRAINT damage_reports_resolved_is_reviewed
        CHECK (status = 'OPEN' OR reviewed_at IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------
-- 7. Times as TIMESTAMPTZ
--    With plain TIMESTAMP, Node and PostgreSQL in different time zones
--    compute the wrong trip duration, so every column the API reads or
--    writes is converted.
-- ---------------------------------------------------------------------
ALTER TABLE rentals        ALTER COLUMN unlocked_at         TYPE TIMESTAMPTZ;
ALTER TABLE rentals        ALTER COLUMN docked_at           TYPE TIMESTAMPTZ;
ALTER TABLE users          ALTER COLUMN created_at          TYPE TIMESTAMPTZ;
ALTER TABLE bikes          ALTER COLUMN location_updated_at TYPE TIMESTAMPTZ;
ALTER TABLE damage_reports ALTER COLUMN created_at          TYPE TIMESTAMPTZ;
ALTER TABLE damage_reports ALTER COLUMN reviewed_at         TYPE TIMESTAMPTZ;

-- ---------------------------------------------------------------------
-- 8. Indexes for the new lookups
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_users_email       ON users (email);
CREATE INDEX IF NOT EXISTS idx_bikes_station     ON bikes (station_id);
CREATE INDEX IF NOT EXISTS idx_bikes_status      ON bikes (status);
CREATE INDEX IF NOT EXISTS idx_qr_codes_payload  ON qr_codes (payload);
CREATE INDEX IF NOT EXISTS idx_rentals_start_stn ON rentals (start_station_id);
CREATE INDEX IF NOT EXISTS idx_rentals_end_stn   ON rentals (end_station_id);

-- ---------------------------------------------------------------------
-- 9. Rebuild the reporting views dropped in section 0
--
-- Same four views, with three corrections for the Milestone 3 schema:
--   * bike status literals are uppercase now ('available' -> 'AVAILABLE'),
--     so station_availability would otherwise always report 0 available
--     bikes rather than failing visibly;
--   * station_availability reads stations.capacity and bikes.station_id
--     instead of counting dock rows, which is what the API does;
--   * username is optional now, so the rider's full_name is shown, falling
--     back to username.
-- ---------------------------------------------------------------------

-- Station map information, as the GET /api/stations endpoint reports it.
CREATE VIEW station_availability AS
SELECT s.station_id,
       s.name,
       s.latitude,
       s.longitude,
       s.capacity,
       COUNT(b.bike_id) FILTER (WHERE b.status = 'AVAILABLE') AS available_bikes,
       GREATEST(s.capacity - COUNT(b.bike_id), 0)             AS free_docks
FROM   stations s
LEFT JOIN bikes b ON b.station_id = s.station_id
GROUP BY s.station_id, s.name, s.latitude, s.longitude, s.capacity;

-- Rider ride history, with the duration rounded up to whole minutes.
-- A ride in progress has a NULL docked_at and therefore NULL minutes_billed.
CREATE VIEW rider_ride_history AS
SELECT r.rental_id,
       r.user_id,
       COALESCE(u.full_name, u.username) AS rider,
       r.bike_id,
       r.unlocked_at,
       r.docked_at,
       CEIL(EXTRACT(EPOCH FROM (r.docked_at - r.unlocked_at)) / 60)::INT AS minutes_billed,
       r.distance_km,
       r.co2_saved_g,
       r.calories_burned,
       r.total_cost,
       r.payment_status
FROM   rentals r
JOIN   users u ON u.user_id = r.user_id;

-- Riders with unpaid rides and the total they owe (US-13).
CREATE VIEW riders_blocked_for_unpaid AS
SELECT u.user_id,
       COALESCE(u.full_name, u.username) AS rider,
       COUNT(*)            AS unpaid_rides,
       SUM(r.total_cost)   AS amount_due
FROM   users u
JOIN   rentals r ON r.user_id = u.user_id
WHERE  r.payment_status = 'unpaid'
GROUP BY u.user_id, u.full_name, u.username;

-- Membership level a rider qualifies for, by completed rides.
-- Reports the qualifying level; it does not update users.
CREATE VIEW rider_membership_check AS
WITH ride_counts AS (
    SELECT u.user_id,
           COALESCE(u.full_name, u.username) AS rider,
           COUNT(r.rental_id)                AS completed_rides
    FROM   users u
    LEFT JOIN rentals r ON r.user_id = u.user_id AND r.docked_at IS NOT NULL
    WHERE  u.role = 'rider'
    GROUP BY u.user_id, u.full_name, u.username
)
SELECT rc.user_id,
       rc.rider,
       rc.completed_rides,
       (SELECT ml.name
        FROM   membership_levels ml
        WHERE  ml.min_rides <= rc.completed_rides
        ORDER BY ml.min_rides DESC
        LIMIT 1) AS level_by_rides
FROM   ride_counts rc;

COMMIT;
