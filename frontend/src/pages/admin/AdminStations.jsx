import { useEffect, useState } from 'react';
import client, { errorMessage } from '../../api/client.js';

export default function AdminStations() {
  const [stations, setStations] = useState([]);
  const [form, setForm] = useState({ name: '', lat: '', lng: '', capacity: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => client.get('/stations').then((r) => setStations(r.data)).catch((e) => setError(errorMessage(e)));
  useEffect(() => { load(); }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const add = async (e) => {
    e.preventDefault();
    setMsg(''); setError('');
    try {
      await client.post('/stations', { name: form.name, lat: Number(form.lat), lng: Number(form.lng), capacity: Number(form.capacity) });
      setMsg('Station added.');
      setForm({ name: '', lat: '', lng: '', capacity: '' });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <main className="page">
      <h1>Stations</h1>
      <form className="card" onSubmit={add}>
        <b>Add station</b>
        <label htmlFor="sn">Name</label>
        <input id="sn" value={form.name} onChange={set('name')} required />
        <div className="grid2">
          <div><label htmlFor="la">Latitude</label><input id="la" type="number" step="any" value={form.lat} onChange={set('lat')} required /></div>
          <div><label htmlFor="lo">Longitude</label><input id="lo" type="number" step="any" value={form.lng} onChange={set('lng')} required /></div>
        </div>
        <label htmlFor="cp">Capacity (docks)</label>
        <input id="cp" type="number" min="1" value={form.capacity} onChange={set('capacity')} required />
        {msg && <div className="ok">{msg}</div>}
        {error && <div className="error">{error}</div>}
        <button className="btn full">Add station</button>
      </form>
      {stations.map((s) => (
        <div className="card row" key={s.station_id}>
          <b>{s.name}</b>
          <span className="muted">{s.available_bikes}/{s.capacity} bikes</span>
        </div>
      ))}
    </main>
  );
}
