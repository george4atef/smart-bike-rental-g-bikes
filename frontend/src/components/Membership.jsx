import { useEffect, useState } from 'react';
import client from '../api/client.js';

/** The rider's level and the promotions open to it (US-19, US-20). */
export default function Membership() {
  const [m, setM] = useState(null);
  useEffect(() => { client.get('/users/me/membership').then((r) => setM(r.data)).catch(() => {}); }, []);
  if (!m) return null;

  const goal = m.next_level ? m.completed_rides + m.next_level.rides_to_go : m.completed_rides || 1;
  const pct = m.next_level ? Math.min(100, Math.round((m.completed_rides / goal) * 100)) : 100;

  return (
    <div className="card">
      <div className="row">
        <b>Membership</b>
        <span className="level">{m.level || 'No level yet'}</span>
      </div>
      <div className="progress"><i style={{ width: `${pct}%` }} /></div>
      <div className="muted">
        {m.next_level
          ? `${m.next_level.rides_to_go} more ${m.next_level.rides_to_go === 1 ? 'ride' : 'rides'} to ${m.next_level.name}`
          : 'Top level reached'}
        {' '}({m.completed_rides} finished)
      </div>
      {m.promotions.length ? (
        m.promotions.map((p) => (
          <div className="promo" key={p.promotion_id}>
            <b className="pct">{p.discount_percent}% off</b> <b>{p.title}</b>
            <div className="muted">{p.description} Until {p.valid_to}.</div>
          </div>
        ))
      ) : (
        <div className="promo muted">No promotions for your level right now.</div>
      )}
      {m.best_discount_percent > 0 && (
        <div className="muted" style={{ marginTop: 8 }}>The best one is taken off your fare automatically when a ride ends.</div>
      )}
    </div>
  );
}
