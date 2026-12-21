import { useEffect, useState } from 'react';
import client, { errorMessage } from '../api/client.js';

/** Confirm the account's phone with a 6-digit code (US-02). */
export default function PhoneVerify() {
  const [s, setS] = useState(null);
  const [sent, setSent] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => client.get('/phone').then((r) => setS(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  if (!s) return null;

  const send = async () => {
    setError(''); setBusy(true);
    try { setSent((await client.post('/phone/send-code')).data); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };
  const verify = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { await client.post('/phone/verify', { code }); setSent(null); setCode(''); load(); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <div className="card">
      <div className="row">
        <b>Phone number</b>
        <span className={`badge ${s.is_phone_verified ? 'verified' : 'pending'}`}>{s.is_phone_verified ? 'verified' : 'not verified'}</span>
      </div>
      <div className="muted">{s.phone_number || 'Add a phone number above, then save it.'}</div>
      {!s.is_phone_verified && s.phone_number && !sent && (
        <button className="btn full" onClick={send} disabled={busy}>Send me a code</button>
      )}
      {sent && (
        <form onSubmit={verify}>
          <div className="muted" style={{ margin: '10px 0' }}>
            Code sent to {sent.sent_to}. It works for {sent.expires_in_minutes} minutes.
            {sent.demo_code && <> Demo mode, no SMS is sent. Your code is <b>{sent.demo_code}</b>.</>}
          </div>
          <div className="inline">
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
            <button className="btn" disabled={busy || code.length !== 6}>Verify</button>
          </div>
        </form>
      )}
      {error && <div className="error">{error}</div>}
    </div>
  );
}
