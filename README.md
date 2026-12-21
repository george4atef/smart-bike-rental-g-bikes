# Smart Bike Rental App - G-Bikes

Software Engineering - GIU Cairo - Milestones 2 and 3

## Team
| Name | ID | Role in team |
|------|----|--------------|
| George Atef | 20003898 | Team leader |
| Abdelrahman Hossam | 19009135 | Member |
| Habiba Ahmed Gharabawy | 19005360 | Member |
| Sara Sameh Nosir | 19002226 | Member |
| Anthony Fady Safwat | 19007401 | Member |
| Patrick Hatem Halim | 19006916 | Member |
| Norelden Mahmoud Mohamed | 19008129 | Member |
| Mohamed Ehab Askander | 14002590 | Member |

## Milestone 2: Database Design

### ERD
Editable diagram: [erd.drawio](docs/erd.drawio)

![ERD](docs/erd.png)

Notation: crow's-foot, with the cardinality also written at both ends of every relationship. The legend is inside the diagram.

### Traceability: entities to user stories
| Entity | Justified by user stories |
|--------|---------------------------|
| users | US-01, US-03, US-04, US-13, US-26 |
| phone_verifications | US-02 |
| id_verifications | US-05, US-06 |
| wallets | US-10, US-11, US-12 |
| wallet_transactions | US-10, US-11, US-12, US-16, US-18, US-22 |
| stations | US-07, US-15, US-25 |
| docks | US-07, US-14, US-15, US-25 |
| bikes | US-08, US-09, US-21, US-24, US-25 |
| pricing_rules | US-11, US-16, US-23, US-27 |
| rentals | US-08, US-11, US-13, US-14, US-22 |
| reservations | US-16, US-17, US-18 |
| membership_levels | US-19, US-27 |
| promotions | US-20, US-27 |
| promotion_levels | US-20, US-27 |
| damage_reports | US-21, US-24 |

All 27 stories of the final Milestone 1 backlog are covered by at least one entity.

### Design notes
- **Roles.** Rider, Admin and Company are all rows of `users`, separated by the `role` column. The Milestone 1 backlog has no Company stories (the client gave no Company requirements), so Company is modelled as a role only. This is an assumption, to be confirmed with the client.
- **Station capacity and available bikes** (US-07) are not stored. Capacity is the number of `docks` of a station; available bikes are the `bikes` docked there with status `available`. Storing them would duplicate data.
- **Rental duration** (US-22) is not stored: it is `docked_at - unlocked_at`.
- **Pricing history.** Each price change by the Admin is a new row in `pricing_rules`. A rental or reservation points to the rule it was charged under, so changing the price never changes old bills (US-23).
- **Retrying the ID check** (US-06) adds a new row to `id_verifications`; a rider is verified when one of their rows has status `passed`.
- **Unpaid rides** (US-13) are `rentals` with `payment_status = 'unpaid'`.
- **Many-to-many.** Promotions and membership levels are linked through the junction table `promotion_levels`.
- **Normalization.** The schema is in 3NF, with two deliberate stored values: `wallets.balance` and `rentals.total_cost`. Both are the billed amounts the rider sees and must not change if a price changes later.
- **Placeholder amounts.** The price per minute, reservation fee, membership thresholds and discounts in the seed data are test values only; the client has not decided them yet.

### Database
- DBMS: PostgreSQL 18
- Database name: smart_bike_rental
- Scripts are in the `schema/` folder; run them in numeric order.

| Script | Contents |
|--------|----------|
| `schema/01_create_tables.sql` | 15 tables with primary keys, foreign keys (each with a justified `ON DELETE` rule), `NOT NULL`, `UNIQUE`, `DEFAULT` and `CHECK` |
| `schema/02_constraints_indexes.sql` | Partial unique indexes (one active rental and one active reservation per bike) and lookup indexes |
| `schema/03_seed_data.sql` | Sample rows for every table |
| `schema/04_milestone3_migration.sql` | Milestone 3: adds `lock_state`, `email`, the `qr_codes` table and the trip metrics (see below) |
| `schema/05_demo_accounts.sql` | Milestone 3: the demo admin and rider the Postman collection logs in as |
| `schema/06_single_station.sql` | Milestone 4 (optional): keeps only the Main Gate station and moves its bikes there. Run last, after 05. Skip it to keep all three seed stations |

#### How to run the schema scripts
1. In pgAdmin 4, create an empty database named `smart_bike_rental`.
2. Open the Query Tool on it and run `01`, then `02`, then `03`.
3. Check the data with `SELECT * FROM <table>;`.

#### Constraint tests
Each of these statements must be rejected after the seed data is loaded:

```sql
-- duplicate username (UNIQUE)
INSERT INTO users (username, password_hash, phone_number) VALUES ('rider_ali', 'x', '+201999999999');
-- rider that does not exist (FOREIGN KEY)
INSERT INTO rentals (user_id, bike_id, pricing_rule_id, start_dock_id) VALUES (999, 1, 2, 1);
-- invalid status (CHECK)
INSERT INTO bikes (qr_code, status) VALUES ('GIU-BIKE-9999', 'flying');
-- second ride on a bike that is already in use (partial UNIQUE index)
INSERT INTO rentals (user_id, bike_id, pricing_rule_id, start_dock_id) VALUES (3, 5, 2, 1);
-- top-up by anything other than Visa (CHECK)
INSERT INTO wallet_transactions (wallet_id, transaction_type, amount, payment_method, card_last_four) VALUES (1, 'top_up', 10, 'cash', '1234');
-- negative wallet balance (CHECK)
UPDATE wallets SET balance = -1 WHERE wallet_id = 1;
-- two bikes in the same dock (UNIQUE)
INSERT INTO bikes (qr_code, dock_id) VALUES ('GIU-BIKE-9998', 1);
-- deleting a rider who has a wallet (ON DELETE RESTRICT)
DELETE FROM users WHERE user_id = 3;
```

---

# Milestone 3: Backend APIs & Endpoints

A Node.js + Express REST API on the Milestone 2 PostgreSQL database, protected
by JWT authentication middleware and tested with Postman.

## How to run

```bash
# 1. Install Node.js LTS from https://nodejs.org/ then, in this folder:
npm install

# 2. Create your own .env from the template and fill in the values
cp .env.example .env        # Windows: copy .env.example .env

# 3. Make sure the database exists and all five scripts have been run
#    in pgAdmin, in numeric order, against smart_bike_rental.

# 4. Start the API
npm run dev                 # nodemon, restarts on every save
npm start                   # plain node
```

The API prints `API on :3000` once it has reached the database. If it prints
`DB connection failed`, the message says which part is wrong:

| Message | Cause |
|---|---|
| `password authentication failed` | wrong password in `DATABASE_URL` |
| `database "..." does not exist` | the name differs from the one in pgAdmin |
| `ECONNREFUSED` | PostgreSQL is not running, or is on another port |

`.env` is in `.gitignore` and is never committed. `.env.example` holds the
same keys with placeholder values.

## Postman

- **Postman workspace:** https://www.postman.com/george-4-atefs-team/my-workspace
- **Collection:** [`postman/smart-bike-rental.postman_collection.json`](postman/smart-bike-rental.postman_collection.json)
  (Collection v2.1 format, in this repository — import the file directly, no Postman
  account needed)

Import the file, set the collection variables `baseUrl` and `deviceKey`
(`deviceKey` must equal `DEVICE_KEY` in your `.env`), and run the folders in
order in the Collection Runner.

Last run: **44 requests, 62 assertions, 0 failures**, against a database with
`schema/01` to `schema/05` applied. Reproduce it without the Postman GUI with:

```bash
npx newman run postman/smart-bike-rental.postman_collection.json \
  --env-var baseUrl=http://localhost:3000/api \
  --env-var deviceKey="$DEVICE_KEY"
```

44 requests in 7 folders, 62 assertions. 19 of the requests are
negative tests: no token (401), wrong role (403), fake QR code (400), a second
unlock of the same bike (409), coordinates out of range (400), and a JWT used
on a device-only route (401).

The collection generates a fresh rider account on every run, so it can be run
repeatedly without resetting the database.

## Architecture

```
src/
├── server.js              loads .env, checks the database, listens
├── app.js                 express(), cors, json, mounts /api, error handler
├── config/db.js           the one PostgreSQL connection pool
├── middleware/
│   ├── auth.js            authenticate (JWT) and authorize(role)
│   ├── deviceAuth.js      x-device-key, for bike locks and GPS units
│   └── errorHandler.js    turns a thrown error into a JSON response
├── routes/                METHOD /url -> middleware chain -> controller
├── controllers/           read req, call a service, send res
├── services/              business rules and SQL
└── utils/
    ├── httpError.js       an error that carries its HTTP status
    └── sustainability.js  distance, CO2 and calorie formulas
```

**The rule:** a controller never writes SQL; a service never touches `req` or
`res`. A service reports a problem by throwing `HttpError(status, message)`,
which `errorHandler` converts into the response.

Every SQL statement uses `$1, $2` placeholders with `pool.query(sql, values)`.
No query is ever built by string concatenation, so a crafted request cannot
change the statement (SQL injection).

The three operations that must not half-happen run inside a transaction with
`BEGIN` / `COMMIT` / `ROLLBACK`: unlocking a bike, ending a rental, and filing
a damage report. Unlocking also takes `SELECT ... FOR UPDATE` on the bike row,
so two riders scanning the same bike at the same moment cannot both pass the
`AVAILABLE` check.

## Authentication

`POST /api/auth/login` checks the password with `bcrypt.compare` and returns a
JWT holding the user's id and role. Every later request sends it as
`Authorization: Bearer <token>`, and `authenticate` verifies it once, in
middleware, before any controller runs. `authorize('admin')` then checks the
role from the same token.

A bike's lock or GPS unit has no account, so those two routes use `deviceAuth`
instead, which compares the `x-device-key` header with `DEVICE_KEY` from
`.env` using a constant-time comparison.

**Registering always creates a rider.** There is no way to register an admin
through the API. To make an account an admin, run in pgAdmin:

```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```

then log in again to get a token carrying the new role.

## Endpoints

`JWT` = any signed-in account · `admin` = admin role · `rider` = rider role ·
`device` = `x-device-key` header

### Auth — `/api/auth`
| Method | Path | Access | User story |
|---|---|---|---|
| POST | `/register` | public | US-01, US-04 |
| POST | `/login` | public | US-03 |

### Users — `/api/users`
| Method | Path | Access | User story |
|---|---|---|---|
| GET | `/me` | JWT | US-03 |
| PATCH | `/me` | JWT | US-26 |
| GET | `/me/stats` | JWT | US-22 |

### Stations — `/api/stations`
| Method | Path | Access | User story |
|---|---|---|---|
| GET | `/` | JWT | US-07 |
| GET | `/:id` | JWT | US-07 |
| POST | `/` | admin | US-25 |

### Bikes — `/api/bikes`
| Method | Path | Access | User story |
|---|---|---|---|
| GET | `/` | JWT | US-07, US-25 |
| GET | `/:id` | JWT | US-25 |
| POST | `/` | admin | US-08, US-25 |
| PATCH | `/:id/status` | admin | US-24, US-25 |
| POST | `/:id/unlock` | rider | US-08, US-13 |
| GET | `/:id/lock-status` | device | US-08 |
| POST | `/:id/location` | device | US-09 |
| GET | `/:id/location` | JWT | US-09 |

### Rentals — `/api/rentals`
| Method | Path | Access | User story |
|---|---|---|---|
| POST | `/:id/end` | JWT | US-11, US-12, US-14, US-15 |
| GET | `/history` | JWT | US-22 |
| GET | `/active` | JWT | US-14 |

### Reports and admin — `/api`
| Method | Path | Access | User story |
|---|---|---|---|
| POST | `/reports` | JWT | US-21 |
| GET | `/reports` | admin | US-24 |
| PATCH | `/reports/:id/resolve` | admin | US-24 |
| GET | `/admin/stats` | admin | US-23, US-25 |

### Reservations — `/api/reservations` (rider)
| Method | Path | Access | User story |
|---|---|---|---|
| POST | `/` | rider | US-16 reserve a bike, fee taken from the wallet |
| GET | `/active` | rider | US-17 the hold in force, with seconds left |
| GET | `/` | rider | US-17 the rider's reservations |
| DELETE | `/:id` | rider | US-18 cancel, fee refunded |

A hold lasts 15 minutes. While it lasts only the holder can unlock the bike.
A hold that runs out is `expired` and the fee is kept. Refunding on cancel is
an assumption; change it in `reservation.service.js` if the client decides
otherwise.

### Phone, membership and ID checks
| Method | Path | Access | User story |
|---|---|---|---|
| GET | `/api/phone` | JWT | US-02 is the phone verified |
| POST | `/api/phone/send-code` | JWT | US-02 make a 6-digit code (returned as `demo_code` outside production; no SMS provider) |
| POST | `/api/phone/verify` | JWT | US-02 check the code |
| GET | `/api/users/me/membership` | JWT | US-19, US-20 level, progress, open promotions |
| POST | `/api/verifications` | JWT | US-05, US-06 submit or retry an ID check |
| GET | `/api/verifications/me` | JWT | US-05, US-06 own attempts |
| GET | `/api/verifications/pending` | admin | US-06 queue |
| PATCH | `/api/verifications/:id` | admin | US-06 pass or fail with a reason |
| GET/POST | `/api/admin/pricing-rules` | admin | US-23, US-27 |
| GET/POST/PATCH | `/api/admin/promotions…` | admin | US-20, US-27 |
| GET/PATCH | `/api/admin/membership-levels…` | admin | US-19, US-27 |

When a ride ends, the biggest active promotion open to the rider's level is
taken off the fare (US-20). The ride summary returns `discount_percent`.

### Status codes
`200` OK · `201` created · `400` bad input or invalid QR · `401` no or bad
token · `403` wrong role · `404` not found · `409` bike taken, active rental,
unpaid ride, or station full

## What Milestone 3 changed in the database

`schema/04_milestone3_migration.sql` keeps the Milestone 2 design and adds
only what the endpoints need:

| Change | Why |
|---|---|
| `users.email`, `users.full_name` | register and log in by email |
| `bikes.lock_state` | the smart lock reads LOCKED / UNLOCKED |
| `bikes.station_id`, `model`, `type` | the occupancy query joins bikes to stations directly |
| `bikes.current_latitude/longitude` renamed to `lat`/`lng` | the location endpoints |
| `stations.capacity` | read directly instead of counting docks on every request |
| `qr_codes` table | a payload can be deactivated and replaced; stores the printable PNG |
| `rentals.start_station_id`, `end_station_id` | a ride now starts when the lock opens, with the bike in no dock |
| `rentals.distance_km`, `co2_saved_g`, `calories_burned` | `/rentals/:id/end` and `/me/stats` |
| bike statuses became uppercase | matches the values the API returns |
| times became `TIMESTAMPTZ` | with plain `TIMESTAMP`, Node and PostgreSQL in different time zones compute the wrong trip duration |

The Milestone 2 tables that Milestone 3 does not expose yet — reservations,
wallets, promotions, membership levels — are untouched and still work. Wallets
are used: ending a ride charges the fare to the rider's wallet, and an unpaid
ride blocks the next rental (US-13).

### Trip figures

`src/utils/sustainability.js` holds the three constants in one place:

| Figure | Value | Meaning |
|---|---|---|
| `CAR_CO2_GRAMS_PER_KM` | 120 | tailpipe CO2 of a small petrol car, per km |
| `CALORIES_PER_KM` | 30 | kcal an average adult burns cycling, per km |
| `AVERAGE_SPEED_KMH` | 15 | used only when the client sends no distance |

The rider app normally sends the distance it tracked. If it does not, the
distance is estimated from how long the bike was out. The duration always
comes from the database clock at both ends, so a wrong clock on the rider's
phone cannot change the bill.

## Copilot

GitHub Copilot and Copilot Chat were used while writing the authentication
middleware, as the brief requires. Screenshots of each member's own session
are in [`docs/copilot/`](docs/copilot/).
