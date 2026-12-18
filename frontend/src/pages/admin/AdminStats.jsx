import { useEffect, useState } from 'react';
import client, { errorMessage } from '../../api/client.js';

export default function AdminStats() {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    client.get('/admin/stats').then((r) => setS(r.data)).catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <main className="page"><div className="error">{error}</div></main>;
  if (!s) return <main className="page"><p className="muted">Loading...</p></main>;

  const fleet = [
    ['Available', s.bikes.available],
    ['Rented', s.bikes.rented],
    ['Maintenance', s.bikes.maintenance],
  ];
  const max = Math.max(1, ...fleet.map((f) => f[1]));

  return (
    <main className="page">
      <h1>Admin statistics</h1>
      <div className="grid2">
        <div className="card stat"><b>{s.bikes.total}</b>bikes</div>
        <div className="card stat"><b>{s.rentals.total}</b>rides</div>
        <div className="card stat"><b>{s.stations.total}</b>stations</div>
        <div className="card stat"><b>{s.riders.total}</b>riders</div>
        <div className="card stat"><b>{s.reports.open}</b>open reports</div>
        <div className="card stat"><b>{s.rentals.revenue.toFixed(2)}</b>revenue (EGP)</div>
      </div>
      <div className="card">
        <b>Fleet status</b>
        <div className="bars" style={{ marginTop: 10 }}>
          {fleet.map(([label, n]) => <div key={label} style={{ height: `${(n / max) * 100}%` }} title={`${label}: ${n}`} />)}
        </div>
        <div className="row muted">{fleet.map(([label, n]) => <span key={label}>{label} {n}</span>)}</div>
      </div>
      <div className="card muted">
        {s.rentals.active} active rides, {s.rentals.unpaid} unpaid, {s.rentals.total_distance_km.toFixed(1)} km total, {(s.rentals.total_co2_saved_g / 1000).toFixed(1)} kg CO2 saved.
      </div>
    </main>
  );
}
