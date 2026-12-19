import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';

export default function Bikes() {
  const [params] = useSearchParams();
  const stationId = params.get('station_id');
  const [bikes, setBikes] = useState([]);
  const [onlyFree, setOnlyFree] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const query = {};
    if (stationId) query.station_id = stationId;
    if (onlyFree) query.status = 'AVAILABLE';
    client
      .get('/bikes', { params: query })
      .then((r) => setBikes(r.data))
      .catch((e) => setError(errorMessage(e)));
  }, [stationId, onlyFree]);

  return (
    <main className="page">
      <h1>Bikes</h1>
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
            <Link className="btn" to={`/unlock/${b.bike_id}`}>Unlock</Link>
          )}
        </div>
      ))}
      {!bikes.length && !error && <p className="muted">No bikes found.</p>}
    </main>
  );
}
