import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker } from 'react-leaflet';
import client, { errorMessage } from '../api/client.js';

const pad = (n) => String(n).padStart(2, '0');

export default function Ride() {
  const [rental, setRental] = useState(undefined); // undefined = loading, null = none
  const [stations, setStations] = useState([]);
  const [endStation, setEndStation] = useState('');
  const [pos, setPos] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    client.get('/rentals/active').then((r) => setRental(r.data || null)).catch((e) => { setError(errorMessage(e)); setRental(null); });
    client.get('/stations').then((r) => setStations(r.data)).catch(() => {});
  }, []);

  // Clock for the ride timer.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Read the bike position every few seconds. A 404 just means no GPS fix yet.
  useEffect(() => {
    if (!rental || summary) return undefined;
    const read = () =>
      client.get(`/bikes/${rental.bike_id}/location`).then((r) => setPos([r.data.lat, r.data.lng])).catch(() => {});
    read();
    const t = setInterval(read, 5000);
    return () => clearInterval(t);
  }, [rental, summary]);

  const endRide = async () => {
    if (!endStation) return setError('Choose the station where you are returning the bike.');
    setError('');
    setBusy(true);
    try {
      const { data } = await client.post(`/rentals/${rental.rental_id}/end`, { end_station_id: Number(endStation) });
      setSummary(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (summary) {
    const r = summary.rental;
    return (
      <main className="page">
        <h1>Ride summary</h1>
        <div className="grid2">
          <div className="card stat"><b>{summary.duration_minutes}</b>minutes</div>
          <div className="card stat"><b>{Number(r.distance_km).toFixed(2)}</b>km</div>
          <div className="card stat"><b>{Number(r.co2_saved_g).toFixed(0)}</b>g CO2 saved</div>
          <div className="card stat"><b>{Number(r.calories_burned).toFixed(0)}</b>kcal</div>
        </div>
        <div className="card row">
          <span>Cost: <b>{Number(r.total_cost).toFixed(2)} EGP</b></span>
          <span className={`badge ${r.payment_status}`}>{r.payment_status}</span>
        </div>
        {r.payment_status === 'unpaid' && <Link className="btn red full" to="/wallet">Pay now in Wallet</Link>}
        <Link className={r.payment_status === 'unpaid' ? 'btn ghost full' : 'btn full'} to="/stations">Back to stations</Link>
      </main>
    );
  }

  if (rental === undefined) return <main className="page"><p className="muted">Loading...</p></main>;

  if (!rental) {
    return (
      <main className="page">
        <h1>Active ride</h1>
        {error && <div className="error">{error}</div>}
        <div className="card">You have no active ride.</div>
        <Link className="btn full" to="/bikes">Find a bike</Link>
      </main>
    );
  }

  const secs = Math.max(0, Math.floor((now - new Date(rental.unlocked_at).getTime()) / 1000));
  return (
    <main className="page">
      <h1>Active ride</h1>
      <div className="timer">{pad(Math.floor(secs / 60))}:{pad(secs % 60)}</div>
      {pos && (
        <div className="map">
          <MapContainer center={pos} zoom={16} style={{ height: '100%' }} key={pos.join()}>
            <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <CircleMarker center={pos} radius={10} pathOptions={{ color: '#C8282B', fillColor: '#C8282B', fillOpacity: 0.9 }} />
          </MapContainer>
        </div>
      )}
      {!pos && <p className="muted">Waiting for the bike's GPS position...</p>}
      <div className="card">
        <label htmlFor="end">Return station</label>
        <select id="end" value={endStation} onChange={(e) => setEndStation(e.target.value)}>
          <option value="">Choose a station</option>
          {stations.map((s) => (
            <option key={s.station_id} value={s.station_id}>{s.name} ({s.free_docks} free docks)</option>
          ))}
        </select>
        {error && <div className="error">{error}</div>}
        <button className="btn red full" onClick={endRide} disabled={busy}>{busy ? 'Ending...' : 'End ride'}</button>
      </div>
    </main>
  );
}
