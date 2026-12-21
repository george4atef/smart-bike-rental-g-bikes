import { useEffect, useState } from 'react';
import client, { errorMessage } from '../../api/client.js';

/** Admin: decide waiting national ID checks (US-06). */
export default function AdminVerifications() {
  const [list, setList] = useState([]);
  const [reason, setReason] = useState({});
  const [error, setError] = useState('');

  const load = () => client.get('/verifications/pending').then((r) => setList(r.data)).catch((e) => setError(errorMessage(e)));
  useEffect(() => { load(); }, []);

  const decide = async (id, status) => {
    setError('');
    try {
      await client.patch(`/verifications/${id}`, { status, failure_reason: status === 'failed' ? reason[id] : undefined });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <main className="page">
      <h1>ID checks</h1>
      {error && <div className="error">{error}</div>}
      {list.map((v) => (
        <div className="card" key={v.id_verification_id}>
          <b>{v.full_name}</b>
          <div className="muted">{v.email}. Photo: {String(v.id_photo_url).replace('photo:', '')}. Sent {new Date(v.submitted_at).toLocaleString()}.</div>
          <input style={{ marginTop: 10 }} placeholder="Reason, if failing" value={reason[v.id_verification_id] || ''} onChange={(e) => setReason({ ...reason, [v.id_verification_id]: e.target.value })} />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn" onClick={() => decide(v.id_verification_id, 'passed')}>Pass</button>
            <button className="btn ghost" onClick={() => decide(v.id_verification_id, 'failed')} disabled={!(reason[v.id_verification_id] || '').trim()}>Fail</button>
          </div>
        </div>
      ))}
      {!list.length && !error && <p className="muted">Nothing waiting.</p>}
    </main>
  );
}
