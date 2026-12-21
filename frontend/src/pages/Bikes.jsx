import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import ReservationCard from '../components/ReservationCard.jsx';

export default function Bikes() {
  const [params] = useSearchParams();
  const stationId = params.get('station_id');
  const [bikes, setBikes] = useState([]);
  const [onlyFree, setOnlyFree] = useState(true);
  const [error, setError] = useState('');
  const [hold, setHold] = useState(null);
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    client.get('/reservations/active').then((r) => setHold(r.data.reservation)).catch(() => {});
  }, [tick]);

  const reserve = async (bikeId) => {
    setError(''); setMsg(''); setBusyId(bikeId);
    try {
      const { data } = await client.post('/reservations', { bike_id: bikeId });
      setMsg(`Bike #${bikeId} is yours for 15 minutes. ${data.fee ? `${Number(data.fee).toFixed(2)} was taken from your wallet.` : ''}`);
      setTick((t) => t + 1);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    const query = {};
    if (stationId) query.station_id = stationId;
    if (onlyFree) query.status = 'AVAILABLE';
    client
      .get('/bikes', { params: query })
      .then((r) => setBikes(r.data))
      .catch((e) => setError(errorMessage(e)));
  }, [stationId, onlyFree, tick]);

  return (
    <main className="page">
      <h1>Bikes</h1>
      {hold && <ReservationCard reservation={hold} onChange={() => { setMsg(''); setTick((t) => t + 1); }} />}
      {msg && <div className="ok">{msg}</div>}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="checkbox" style={{ width: 'auto' }} checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
        Only available bikes
      </label>
      {stationId && <p className="muted">Filtered by station #{stationId}. <Link to="/bikes">Clear</Link></p>}
      {error && <div className="error">{error}</div>}
      {bikes.map((b) => (
        <div className="card row" key={b.bike_id}>
          <div>
            <b>{b.model}</b> <span className={`badge ${b.status}`}>{b.status}</span>
            <div className="muted">{b.type} - {b.station_name || 'on a ride'}</div>
          </div>
          {b.status === 'AVAILABLE' && (
            <div className="actions">
              <Link className="btn" to={`/unlock/${b.bike_id}`}>Unlock</Link>
              {!hold && (
                <button className="btn ghost" onClick={() => reserve(b.bike_id)} disabled={busyId === b.bike_id}>
                  {busyId === b.bike_id ? 'Reserving...' : 'Reserve'}
                </button>
              )}
            </div>
          )}
          {hold && hold.bike_id === b.bike_id && <Link className="btn" to={`/unlock/${b.bike_id}`}>Unlock</Link>}
        </div>
      ))}
      {!bikes.length && !error && <p className="muted">No bikes found.</p>}
    </main>
  );
}
