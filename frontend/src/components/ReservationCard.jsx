import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** The rider's active 15-minute hold, with a live countdown (US-17, US-18). */
export default function ReservationCard({ reservation, onChange }) {
  const [left, setLeft] = useState(reservation.seconds_left);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLeft(reservation.seconds_left);
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [reservation.reservation_id, reservation.seconds_left]);

  // When the clock reaches zero the server frees the bike; reload to match.
  useEffect(() => { if (left === 0) onChange(); }, [left]);

  const cancel = async () => {
    setError(''); setBusy(true);
    try {
      await client.delete(`/reservations/${reservation.reservation_id}`);
      onChange();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="card reserve">
      <div className="row">
        <div>
          <b>Bike #{reservation.bike_id} is held for you</b>
          <div className="muted">{reservation.station_name || 'Main Gate'}</div>
        </div>
        <div className="countdown" aria-label="Time left">{clock(left)}</div>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="row" style={{ marginTop: 12 }}>
        <Link className="btn" to={`/unlock/${reservation.bike_id}`}>Scan and unlock</Link>
        <button className="btn ghost" onClick={cancel} disabled={busy}>Cancel and refund</button>
      </div>
    </div>
  );
}
