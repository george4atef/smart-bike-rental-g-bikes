import { useEffect, useState } from 'react';
import client, { errorMessage } from '../../api/client.js';

export default function AdminBikes() {
  const [bikes, setBikes] = useState([]);
  const [stations, setStations] = useState([]);
  const [form, setForm] = useState({ model: '', type: 'CITY', station_id: '' });
  const [qr, setQr] = useState(null);
  const [error, setError] = useState('');

  const load = () => client.get('/bikes').then((r) => setBikes(r.data)).catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    load();
    client.get('/stations').then((r) => setStations(r.data)).catch(() => {});
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const add = async (e) => {
    e.preventDefault();
    setError(''); setQr(null);
    try {
      const { data } = await client.post('/bikes', { ...form, station_id: Number(form.station_id) });
      setQr(data.qr);
      setForm({ model: '', type: 'CITY', station_id: '' });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const setStatus = async (id, status) => {
    setError('');
    try {
      await client.patch(`/bikes/${id}/status`, { status });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <main className="page">
      <h1>Bikes</h1>
      <form className="card" onSubmit={add}>
        <b>Add bike</b>
        <label htmlFor="m">Model</label>
        <input id="m" value={form.model} onChange={set('model')} required />
        <label htmlFor="t">Type</label>
        <select id="t" value={form.type} onChange={set('type')}>
          <option>CITY</option><option>ELECTRIC</option><option>CARGO</option>
        </select>
        <label htmlFor="st">Station</label>
        <select id="st" value={form.station_id} onChange={set('station_id')} required>
          <option value="">Choose station</option>
          {stations.map((s) => <option key={s.station_id} value={s.station_id}>{s.name}</option>)}
        </select>
        <button className="btn full">Add bike</button>
      </form>
      {error && <div className="error">{error}</div>}
      {qr && (
        <div className="card" style={{ textAlign: 'center' }}>
          <b>Print this QR code for the bike</b>
          <img src={qr.qr_data_url} alt="Bike QR code" width="180" />
          <div className="muted">{qr.payload}</div>
        </div>
      )}
      {bikes.map((b) => (
        <div className="card row" key={b.bike_id}>
          <div>
            <b>#{b.bike_id} {b.model}</b> <span className={`badge ${b.status}`}>{b.status}</span>
            <div className="muted">{b.type} - {b.station_name || 'on a ride'}</div>
          </div>
          {b.status === 'AVAILABLE' && <button className="btn ghost" onClick={() => setStatus(b.bike_id, 'MAINTENANCE')}>Maintenance</button>}
          {b.status === 'MAINTENANCE' && <button className="btn ghost" onClick={() => setStatus(b.bike_id, 'AVAILABLE')}>Back in service</button>}
        </div>
      ))}
    </main>
  );
}
