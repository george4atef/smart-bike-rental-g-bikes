-- =====================================================================
-- Smart Bike Rental App - Milestone 4
-- 07_monorail_station.sql : add the Monorail Station next to Main Gate
--
-- Run after 06_single_station.sql. Safe to run twice: it adds the station
-- and its four docks only if they are missing, and moves one available
-- bike there only while the station has no bike. The coordinates are
-- placeholders for the demo map, like the other stations'.
-- =====================================================================

BEGIN;

INSERT INTO stations (name, latitude, longitude, capacity)
SELECT 'Monorail Station', 30.009000, 31.704000, 4
WHERE NOT EXISTS (SELECT 1 FROM stations WHERE name = 'Monorail Station');

INSERT INTO docks (station_id, dock_number)
SELECT s.station_id, n
FROM   stations s, generate_series(1, 4) AS n
WHERE  s.name = 'Monorail Station'
  AND  NOT EXISTS (SELECT 1 FROM docks d WHERE d.station_id = s.station_id);

-- One available bike from Main Gate moves to the first Monorail dock, so
-- both stations have a bike to rent.
UPDATE bikes b
SET    station_id = s.station_id,
       dock_id    = (SELECT d.dock_id FROM docks d
                     WHERE d.station_id = s.station_id AND d.dock_number = 1),
       lat        = s.latitude,
       lng        = s.longitude
FROM   stations s
WHERE  s.name = 'Monorail Station'
  AND  b.bike_id = (SELECT x.bike_id FROM bikes x
                    JOIN stations m ON m.station_id = x.station_id
                    WHERE m.name = 'Main Gate' AND x.status = 'AVAILABLE'
                    ORDER BY x.bike_id DESC LIMIT 1)
  AND  NOT EXISTS (SELECT 1 FROM bikes y WHERE y.station_id = s.station_id);

COMMIT;
