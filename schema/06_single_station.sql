-- =====================================================================
-- Smart Bike Rental App - Milestone 4
-- 06_single_station.sql : keep only the Main Gate station
--
-- Run after 05_demo_accounts.sql. The earlier files are not changed, so
-- the Milestone 2 and 3 deliverables stay as they were submitted.
--
-- Library and Engineering Hall are removed together with the bikes parked
-- there and every ride, reservation and wallet record that touches them.
-- The two bikes that were not parked at Main Gate (the bike out on a ride
-- and the one the demo rides move around) are placed back at Main Gate.
-- =====================================================================

BEGIN;

CREATE TEMP TABLE drop_stations AS
SELECT station_id FROM stations WHERE name <> 'Main Gate';

CREATE TEMP TABLE drop_bikes AS
SELECT bike_id FROM bikes
WHERE  station_id IN (SELECT station_id FROM drop_stations)
  AND  status <> 'AVAILABLE'
   OR  bike_id IN (SELECT b.bike_id FROM bikes b
                   JOIN docks d ON d.dock_id = b.dock_id
                   WHERE d.station_id IN (SELECT station_id FROM drop_stations)
                     AND b.status <> 'AVAILABLE');

-- Rides that start or end at a removed station, or use a removed bike.
CREATE TEMP TABLE drop_rentals AS
SELECT rental_id FROM rentals
WHERE  start_station_id IN (SELECT station_id FROM drop_stations)
   OR  end_station_id   IN (SELECT station_id FROM drop_stations)
   OR  bike_id          IN (SELECT bike_id FROM drop_bikes);

DELETE FROM wallet_transactions
WHERE  rental_id IN (SELECT rental_id FROM drop_rentals)
   OR  reservation_id IN (SELECT reservation_id FROM reservations
                          WHERE bike_id IN (SELECT bike_id FROM drop_bikes));

DELETE FROM rentals      WHERE rental_id IN (SELECT rental_id FROM drop_rentals);
DELETE FROM reservations WHERE bike_id   IN (SELECT bike_id   FROM drop_bikes);

-- Remaining bikes go to free Main Gate docks, available and locked.
UPDATE bikes SET dock_id = NULL
WHERE  bike_id NOT IN (SELECT bike_id FROM drop_bikes)
  AND  (station_id IS DISTINCT FROM (SELECT station_id FROM stations WHERE name = 'Main Gate')
        OR station_id IS NULL);

WITH homeless AS (
    SELECT bike_id, ROW_NUMBER() OVER (ORDER BY bike_id) AS n
    FROM   bikes
    WHERE  dock_id IS NULL AND bike_id NOT IN (SELECT bike_id FROM drop_bikes)
), free_docks AS (
    SELECT d.dock_id, ROW_NUMBER() OVER (ORDER BY d.dock_number) AS n
    FROM   docks d
    WHERE  d.station_id = (SELECT station_id FROM stations WHERE name = 'Main Gate')
      AND  d.dock_id NOT IN (SELECT dock_id FROM bikes WHERE dock_id IS NOT NULL)
)
UPDATE bikes b
SET    dock_id = f.dock_id,
       station_id = (SELECT station_id FROM stations WHERE name = 'Main Gate'),
       status = 'AVAILABLE',
       lock_state = 'LOCKED'
FROM   homeless h JOIN free_docks f ON f.n = h.n
WHERE  b.bike_id = h.bike_id;

DELETE FROM bikes    WHERE bike_id    IN (SELECT bike_id    FROM drop_bikes);
DELETE FROM stations WHERE station_id IN (SELECT station_id FROM drop_stations);

COMMIT;
