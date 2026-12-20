import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';

export default function History() {
  const [rides, setRides] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    client.get('/rentals/history').then((r) => setRides(r.data)).catch((e) => { setError(errorMessage(e)); setRides([]); });
  }, []);

  return (
    <main className="page">
      <h1>Ride history</h1>
      {error && <div className="error">{error}</div>}
      {rides === null && <p className="muted">Loading...</p>}
      {rides?.map((r) => (
        <div className="card" key={r.rental_id}>
          <div className="row">
            <b>{r.start_station_name || 'Station'} to {r.end_station_name || 'in progress'}</b>
            <span className={`badge ${r.payment_status}`}>{r.payment_status}</span>
          </div>
          <div className="muted">{new Date(r.unlocked_at).toLocaleString()}</div>
          {r.docked_at && (
            <div className="muted">
              {r.duration_minutes} min, {Number(r.distance_km ?? 0).toFixed(2)} km, {Number(r.total_cost ?? 0).toFixed(2)} EGP
            </div>
          )}
          {r.payment_status === 'unpaid' && <Link className="btn red full" to="/wallet">Pay now</Link>}
        </div>
      ))}
      {rides && !rides.length && !error && <p className="muted">No rides yet.</p>}
    </main>
  );
}
