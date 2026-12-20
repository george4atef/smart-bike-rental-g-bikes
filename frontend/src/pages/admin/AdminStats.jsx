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

  // The API counts only three statuses; whatever is left of the total is reserved.
  const reserved = Math.max(0, s.bikes.total - s.bikes.available - s.bikes.rented - s.bikes.maintenance);
  const fleet = [
    ['Available', s.bikes.available],
    ['Reserved', reserved],
    ['Rented', s.bikes.rented],
    ['Maintenance', s.bikes.maintenance],
  ];
  const max = Math.max(1, ...fleet.map((f) => f[1]));

  return (
    <main className="page">
      <h1>Admin statistics</h1>
      <div className="grid2">
        <div className="card stat"><b>{s.bikes.total}</b>{s.bikes.total === 1 ? 'bike' : 'bikes'}</div>
        <div className="card stat"><b>{s.rentals.total}</b>{s.rentals.total === 1 ? 'ride' : 'rides'}</div>
        <div className="card stat"><b>{s.stations.total}</b>{s.stations.total === 1 ? 'station' : 'stations'}</div>
        <div className="card stat"><b>{s.riders.total}</b>{s.riders.total === 1 ? 'rider' : 'riders'}</div>
        <div className="card stat"><b>{s.reports.open}</b>{s.reports.open === 1 ? 'open report' : 'open reports'}</div>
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
        {s.rentals.active} active {s.rentals.active === 1 ? 'ride' : 'rides'}, {s.rentals.unpaid} unpaid, {s.rentals.total_distance_km.toFixed(1)} km total, {(s.rentals.total_co2_saved_g / 1000).toFixed(1)} kg CO2 saved.
      </div>
    </main>
  );
}
