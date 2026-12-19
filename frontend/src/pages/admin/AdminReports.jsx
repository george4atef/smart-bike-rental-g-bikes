import { useEffect, useState } from 'react';
import client, { errorMessage } from '../../api/client.js';

export default function AdminReports() {
  const [reports, setReports] = useState([]);
  const [error, setError] = useState('');

  const load = () => client.get('/reports').then((r) => setReports(r.data)).catch((e) => setError(errorMessage(e)));
  useEffect(() => { load(); }, []);

  const resolve = async (id, returnToService) => {
    setError('');
    try {
      await client.patch(`/reports/${id}/resolve`, { return_to_service: returnToService });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <main className="page">
      <h1>Damage reports</h1>
      {error && <div className="error">{error}</div>}
      {reports.map((r) => (
        <div className="card" key={r.damage_report_id}>
          <div className="row">
            <b>Bike #{r.bike_id} {r.bike_model}</b>
            <span className={`badge ${r.status}`}>{r.status}</span>
          </div>
          <p>{r.description}</p>
          <div className="muted">By {r.reported_by} on {new Date(r.created_at).toLocaleDateString()}</div>
          {r.status === 'OPEN' && (
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn" onClick={() => resolve(r.damage_report_id, true)}>Resolve and return to service</button>
              <button className="btn ghost" onClick={() => resolve(r.damage_report_id, false)}>Resolve only</button>
            </div>
          )}
        </div>
      ))}
      {!reports.length && !error && <p className="muted">No reports.</p>}
    </main>
  );
}
