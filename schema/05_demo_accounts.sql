-- =====================================================================
-- Smart Bike Rental App - Milestone 3
-- 05_demo_accounts.sql : accounts the Postman collection logs in as
--
-- Run after 04_milestone3_migration.sql.
--
-- These are TEST accounts for the Postman Collection Runner and the live
-- demo. Both use the password "password123", which is why this file must
-- never be run against anything but a local development database.
--
-- The admin exists here because an admin cannot be created through the
-- API: POST /api/auth/register always creates a rider, by design, so that
-- nobody can register themselves an admin account. The brief's manual
-- route is the same thing done by hand:
--     UPDATE users SET role = 'admin' WHERE email = '...';
-- Seeding it instead lets the whole collection pass in one Runner pass.
-- =====================================================================

BEGIN;

-- bcrypt hash of 'password123', cost 10.
INSERT INTO users (full_name, email, password_hash, phone_number, role)
VALUES
  ('Demo Admin', 'admin.one@giu.edu',
   '$2b$10$boKpOAqtctBvUVY8bU1hleXsUcnNev8PM9GHSwVQT1yAR.teXuI/G',
   '+201000000100', 'admin'),
  ('Demo Rider', 'rider.demo@giu.edu',
   '$2b$10$boKpOAqtctBvUVY8bU1hleXsUcnNev8PM9GHSwVQT1yAR.teXuI/G',
   '+201000000101', 'rider')
ON CONFLICT (email) DO NOTHING;

-- Every rider needs a wallet before a ride can be charged to it, and the
-- demo rider is given a balance so the test ride settles as paid.
INSERT INTO wallets (user_id, balance)
SELECT user_id, 100.00 FROM users
WHERE  email IN ('admin.one@giu.edu', 'rider.demo@giu.edu')
AND    user_id NOT IN (SELECT user_id FROM wallets);

COMMIT;
