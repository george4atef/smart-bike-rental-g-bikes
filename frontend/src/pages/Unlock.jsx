import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import client from '../api/client.js';

// Clear, specific messages for each way an unlock can fail.
function unlockMessage(err) {
  if (!err.response) return 'You are offline. Unlocking a bike needs internet.';
  const { status, data } = err.response;
  if (status === 400) return 'That QR code is not valid for this bike. Scan the code on the bike.';
  if (status === 409) return data?.error || 'This bike is taken or you already have an active ride.';
  return data?.error || `Something went wrong (${status}).`;
}

export default function Unlock() {
  const { bikeId } = useParams();
  const nav = useNavigate();
  const scanner = useRef(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);

  const unlock = async (payload) => {
    setError('');
    setBusy(true);
    try {
      await client.post(`/bikes/${bikeId}/unlock`, { qr_payload: payload.trim() });
      nav('/ride', { replace: true });
    } catch (err) {
      setError(unlockMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    try {
      if (scanner.current?.isScanning) await scanner.current.stop();
    } catch { /* already stopped */ }
    setScanning(false);
  };

  const startScan = async () => {
    setError('');
    try {
      scanner.current = new Html5Qrcode('qr-reader');
      setScanning(true);
      await scanner.current.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 220 },
        async (text) => {
          await stop();
          unlock(text);
        },
      );
    } catch {
      setScanning(false);
      setError('Camera not available. Enter the code manually below.');
    }
  };

  useEffect(() => () => { stop(); }, []); // eslint-disable-line

  return (
    <main className="page">
      <h1>Unlock bike #{bikeId}</h1>
      <div className="card">
        <div id="qr-reader" style={{ width: '100%' }} />
        {!scanning && (
          <button className="btn full" onClick={startScan} disabled={busy}>Scan bike QR code</button>
        )}
        {scanning && <button className="btn ghost full" onClick={stop}>Stop camera</button>}
      </div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); unlock(code); }}>
        <label htmlFor="code">Or enter code</label>
        <input id="code" placeholder="GIU-BIKE-XXXXXXXXXXXXXXXX" value={code} onChange={(e) => setCode(e.target.value)} required />
        <button className="btn full" disabled={busy}>{busy ? 'Unlocking...' : 'Unlock'}</button>
      </form>
      {error && <div className="error">{error}</div>}
    </main>
  );
}
