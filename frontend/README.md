# Frontend - Smart Bike Rental (Milestone 4)

React single-page app (Vite) that installs as a PWA. It talks only to the Express API from Milestone 3.

## How to run

```bash
cd frontend
npm install
cp .env.example .env      # set VITE_API_URL if the API is not on localhost:3000
npm run dev               # http://localhost:5173
```

Start the API first (`npm start` in the repo root). Demo logins: `rider.demo@giu.edu` and `admin.one@giu.edu`, password `password123`.

PWA check: `npm run build` then `npm run preview`, and open DevTools -> Application.

Deployed link: not deployed. The app runs locally with the steps above. Offline mode and install work on `localhost` after `npm run build` and `npm run preview`. For an HTTPS host, `netlify.toml` and `render.yaml` are in the repo (PR #24).

## Pages and user stories

User stories are taken from the Milestone 3 route comments.

| Page | Route | API calls | Access | Story | Owner |
|---|---|---|---|---|---|
| Register | /register | POST /api/auth/register | public | US-01 | Sara Sameh Nosir |
| Login | /login | POST /api/auth/login | public | US-03 | Sara Sameh Nosir |
| Stations | /stations | GET /api/stations | rider | US-07 | Patrick Hatem Halim |
| Bikes | /bikes | GET /api/bikes | rider | US-07 | Patrick Hatem Halim |
| Unlock (QR) | /unlock/:bikeId | POST /api/bikes/:id/unlock | rider | US-08 | Norelden Mahmoud Mohamed |
| Active ride + summary | /ride | GET /api/rentals/active, GET /api/bikes/:id/location, POST /api/rentals/:id/end | rider | US-09, US-14 | Norelden Mahmoud Mohamed |
| History | /history | GET /api/rentals/history | rider | US-22 | Anthony Fady Safwat |
| Profile and stats | /profile | GET/PATCH /api/users/me, GET /api/users/me/stats | rider | US-22 | Anthony Fady Safwat |
| Report damage | /report | POST /api/reports | rider | US-21 | Anthony Fady Safwat |
| Admin: stations | /admin/stations | GET/POST /api/stations | admin | US-25 | Habiba Ahmed Gharabawy |
| Admin: bikes | /admin/bikes | GET/POST /api/bikes, PATCH /api/bikes/:id/status | admin | US-24, US-25 | Habiba Ahmed Gharabawy |
| Admin: reports | /admin/reports | GET /api/reports, PATCH /api/reports/:id/resolve | admin | US-24 | Habiba Ahmed Gharabawy |
| Admin: statistics | /admin/stats | GET /api/admin/stats | admin | US-23, US-25 | Habiba Ahmed Gharabawy |
| Bikes: reserve, countdown, cancel | /bikes | POST /api/reservations, GET /api/reservations/active, DELETE /api/reservations/:id | rider | US-16, US-17, US-18 | George Atef |
| Profile: membership, phone code, ID check | /profile | GET /api/users/me/membership, /api/phone/*, /api/verifications | rider | US-02, US-05, US-06, US-19, US-20 | George Atef |
| Wallet | /wallet | GET /api/wallet, POST /api/wallet/top-up, POST /api/wallet/pay/:id | rider | US-10, US-12, US-13 | George Atef |
| Admin: pricing and offers | /admin/pricing | /api/admin/pricing-rules, /promotions, /membership-levels | admin | US-19, US-20, US-23, US-27 | George Atef |
| Admin: ID checks | /admin/ids | GET /api/verifications/pending, PATCH /api/verifications/:id | admin | US-06 | George Atef |
| Offline page | /offline.html | none (static) | public | PWA | Mohamed Ehab Askander |

## Structure

- `src/api/client.js` - Axios instance, attaches the JWT, sends the rider to /login on a 401.
- `src/context/AuthContext.jsx` and `src/components/ProtectedRoute.jsx` - login state, rider/admin route guard.
- `vite.config.js` - PWA manifest and Workbox caching (only GET requests are cached).
- `public/offline.html`, `OfflineBanner.jsx`, `InstallButton.jsx` - offline and install features.

Hiding a page in React is only for user experience; the real protection is the `authenticate` and `authorize('admin')` middleware on the API.
