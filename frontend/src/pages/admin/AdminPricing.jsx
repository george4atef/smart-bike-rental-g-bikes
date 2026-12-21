import { useEffect, useState } from 'react';
import client, { errorMessage } from '../../api/client.js';

const today = () => new Date().toISOString().slice(0, 10);
const day = (v) => String(v).slice(0, 10);

/** Admin: prices (US-23), membership levels (US-19) and promotions (US-20, US-27). */
export default function AdminPricing() {
  const [rules, setRules] = useState([]);
  const [levels, setLevels] = useState([]);
  const [promos, setPromos] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [price, setPrice] = useState({ price_per_minute: '', reservation_fee: '' });
  const [promo, setPromo] = useState({ title: '', description: '', discount_percent: '', valid_from: today(), valid_to: '', levels: [] });

  const load = () => {
    client.get('/admin/pricing-rules').then((r) => setRules(r.data)).catch((e) => setError(errorMessage(e)));
    client.get('/admin/membership-levels').then((r) => setLevels(r.data)).catch((e) => setError(errorMessage(e)));
    client.get('/admin/promotions').then((r) => setPromos(r.data)).catch((e) => setError(errorMessage(e)));
  };
  useEffect(() => { load(); }, []);

  const run = async (fn, ok) => {
    setError(''); setMsg('');
    try { await fn(); setMsg(ok); load(); } catch (err) { setError(errorMessage(err)); }
  };

  const addPrice = (e) => {
    e.preventDefault();
    run(async () => {
      await client.post('/admin/pricing-rules', { price_per_minute: Number(price.price_per_minute), reservation_fee: Number(price.reservation_fee) });
      setPrice({ price_per_minute: '', reservation_fee: '' });
    }, 'New prices are in force. Old rides keep the price they started with.');
  };

  const saveLevel = (l) => run(() => client.patch(`/admin/membership-levels/${l.membership_level_id}`, { name: l.name, min_rides: Number(l.min_rides) }), `${l.name} saved.`);

  const addPromo = (e) => {
    e.preventDefault();
    run(async () => {
      const { data } = await client.post('/admin/promotions', {
        title: promo.title, description: promo.description || undefined,
        discount_percent: Number(promo.discount_percent), valid_from: promo.valid_from, valid_to: promo.valid_to,
      });
      for (const id of promo.levels) await client.post(`/admin/promotions/${data.promotion_id}/levels/${id}`);
      setPromo({ title: '', description: '', discount_percent: '', valid_from: today(), valid_to: '', levels: [] });
    }, 'Promotion created.');
  };

  const toggleLevel = (id) => setPromo((p) => ({ ...p, levels: p.levels.includes(id) ? p.levels.filter((x) => x !== id) : [...p.levels, id] }));
  const current = rules[0];

  return (
    <main className="page">
      <h1>Pricing and offers</h1>
      {msg && <div className="ok">{msg}</div>}
      {error && <div className="error">{error}</div>}

      <h2>Prices</h2>
      {current && (
        <div className="card">
          <b>Now: {Number(current.price_per_minute).toFixed(2)} per minute</b>
          <div className="muted">Reservation fee {Number(current.reservation_fee).toFixed(2)}. Set {day(current.effective_from)}.</div>
        </div>
      )}
      <form className="card" onSubmit={addPrice}>
        <label htmlFor="ppm">New price per minute</label>
        <input id="ppm" type="number" step="0.01" min="0.01" inputMode="decimal" value={price.price_per_minute} onChange={(e) => setPrice({ ...price, price_per_minute: e.target.value })} required />
        <label htmlFor="rf">New reservation fee</label>
        <input id="rf" type="number" step="0.01" min="0" inputMode="decimal" value={price.reservation_fee} onChange={(e) => setPrice({ ...price, reservation_fee: e.target.value })} required />
        <button className="btn full">Set new prices</button>
      </form>

      <h2>Membership levels</h2>
      {levels.map((l) => (
        <div className="card" key={l.membership_level_id}>
          <div className="inline">
            <input aria-label="Level name" value={l.name} onChange={(e) => setLevels(levels.map((x) => (x === l ? { ...x, name: e.target.value } : x)))} />
            <input aria-label="Rides needed" type="number" min="0" inputMode="numeric" style={{ maxWidth: 90 }} value={l.min_rides} onChange={(e) => setLevels(levels.map((x) => (x === l ? { ...x, min_rides: e.target.value } : x)))} />
            <button className="btn ghost" onClick={() => saveLevel(l)}>Save</button>
          </div>
          <div className="muted">Reached after {l.min_rides} finished rides.</div>
        </div>
      ))}

      <h2>Promotions</h2>
      {promos.map((p) => (
        <div className="card" key={p.promotion_id}>
          <div className="row">
            <div>
              <b>{p.title}</b> <span className={`badge ${p.is_active ? 'verified' : 'failed'}`}>{p.is_active ? 'on' : 'off'}</span>
              <div className="muted">{Number(p.discount_percent)}% off, {day(p.valid_from)} to {day(p.valid_to)}</div>
              <div className="muted">For: {p.membership_levels.map((l) => l.name).join(', ') || 'nobody yet'}</div>
            </div>
            <button className="btn ghost" onClick={() => run(() => client.patch(`/admin/promotions/${p.promotion_id}/status`, { is_active: !p.is_active }), `${p.title} is now ${p.is_active ? 'off' : 'on'}.`)}>
              Turn {p.is_active ? 'off' : 'on'}
            </button>
          </div>
        </div>
      ))}
      <form className="card" onSubmit={addPromo}>
        <b>New promotion</b>
        <label htmlFor="pt">Title</label>
        <input id="pt" value={promo.title} onChange={(e) => setPromo({ ...promo, title: e.target.value })} required />
        <label htmlFor="pd">Short description</label>
        <input id="pd" value={promo.description} onChange={(e) => setPromo({ ...promo, description: e.target.value })} />
        <label htmlFor="pp">Discount percent</label>
        <input id="pp" type="number" step="0.5" min="1" max="100" inputMode="decimal" value={promo.discount_percent} onChange={(e) => setPromo({ ...promo, discount_percent: e.target.value })} required />
        <label htmlFor="pf">From</label>
        <input id="pf" type="date" value={promo.valid_from} onChange={(e) => setPromo({ ...promo, valid_from: e.target.value })} required />
        <label htmlFor="pv">Until</label>
        <input id="pv" type="date" value={promo.valid_to} onChange={(e) => setPromo({ ...promo, valid_to: e.target.value })} required />
        <label>Open to</label>
        {levels.map((l) => (
          <label key={l.membership_level_id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={promo.levels.includes(l.membership_level_id)} onChange={() => toggleLevel(l.membership_level_id)} />
            {l.name}
          </label>
        ))}
        <button className="btn full">Create promotion</button>
      </form>
    </main>
  );
}
