import { useEffect, useState } from 'react';
import client, { errorMessage } from '../api/client.js';

export default function Report() {
  const [bikes, setBikes] = useState([]);
  const [bikeId, setBikeId] = useState('');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    client.get('/bikes').then((r) => setBikes(r.data)).catch((e) => setError(errorMessage(e)));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(''); setError(''); setBusy(true);
    try {
      await client.post('/reports', { bike_id: Number(bikeId), description });
      setMsg('Report sent. Thank you!');
      setDescription(''); setBikeId('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <h1>Report damage</h1>
      <form className="card" onSubmit={submit}>
        <label htmlFor="bike">Bike</label>
        <select id="bike" value={bikeId} onChange={(e) => setBikeId(e.target.value)} required>
          <option value="">Select bike</option>
          {bikes.map((b) => <option key={b.bike_id} value={b.bike_id}>#{b.bike_id} {b.model}</option>)}
        </select>
        <label htmlFor="d">Describe the damage</label>
        <textarea id="d" rows="4" value={description} onChange={(e) => setDescription(e.target.value)} required />
        {msg && <div className="ok">{msg}</div>}
        {error && <div className="error">{error}</div>}
        <button className="btn full" disabled={busy}>{busy ? 'Sending...' : 'Send report'}</button>
      </form>
    </main>
  );
}
