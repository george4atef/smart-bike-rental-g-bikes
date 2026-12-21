import { useEffect, useState } from 'react';
import client, { errorMessage } from '../api/client.js';

/** National ID check: submit (US-05) and retry after a failure (US-06). */
export default function IdVerify() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ national_id_number: '', full_name: '', photo: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => client.get('/verifications/me').then((r) => setData(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  if (!data) return null;

  const latest = data.attempts[0];
  const waiting = latest && latest.status === 'pending';

  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      await client.post('/verifications', {
        national_id_number: form.national_id_number,
        full_name: form.full_name,
        id_photo_url: `photo:${form.photo}`,
      });
      setForm({ national_id_number: '', full_name: '', photo: '' });
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div className="row">
        <b>National ID check</b>
        <span className={`badge ${data.is_verified ? 'verified' : latest ? latest.status : 'pending'}`}>
          {data.is_verified ? 'verified' : latest ? latest.status : 'not submitted'}
        </span>
      </div>
      {latest && latest.status === 'failed' && (
        <div className="error">The check failed: {latest.failure_reason} Please check your details and try again.</div>
      )}
      {waiting && <div className="muted" style={{ marginTop: 8 }}>Submitted. An admin will review it.</div>}
      {!data.is_verified && !waiting && (
        <form onSubmit={submit}>
          <label htmlFor="nid">National ID number (14 digits)</label>
          <input id="nid" inputMode="numeric" maxLength={14} value={form.national_id_number} onChange={(e) => setForm({ ...form, national_id_number: e.target.value.replace(/\D/g, '') })} required />
          <label htmlFor="nm">Name as written on the ID</label>
          <input id="nm" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required />
          <label htmlFor="ph">Photo of the ID</label>
          <input id="ph" type="file" accept="image/*" onChange={(e) => setForm({ ...form, photo: e.target.files[0]?.name || '' })} required />
          {error && <div className="error">{error}</div>}
          <button className="btn full" disabled={busy || form.national_id_number.length !== 14}>{latest ? 'Try again' : 'Submit for review'}</button>
        </form>
      )}
    </div>
  );
}
