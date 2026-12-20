import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    client.get('/users/me').then((r) => { setProfile(r.data); setName(r.data.full_name); setPhone(r.data.phone_number || ''); }).catch((e) => setError(errorMessage(e)));
    client.get('/users/me/stats').then((r) => setStats(r.data)).catch(() => {});
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setMsg(''); setError('');
    try {
      const body = { full_name: name };
      if (phone) body.phone_number = phone;
      const { data } = await client.patch('/users/me', body);
      setProfile(data);
      setMsg('Profile updated.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <main className="page">
      <h1>Profile</h1>
      {stats && (
        <div className="grid2">
          <div className="card stat"><b>{stats.total_rides}</b>{stats.total_rides === 1 ? 'ride' : 'rides'}</div>
          <div className="card stat"><b>{Number(stats.total_distance_km).toFixed(2)}</b>km</div>
          <div className="card stat"><b>{stats.total_co2_saved_kg}</b>kg CO2 saved</div>
          <div className="card stat"><b>{Math.round(stats.total_calories_burned)}</b>kcal</div>
        </div>
      )}
      {profile && (
        <form className="card" onSubmit={save}>
          <div className="muted">{profile.email}</div>
          <label htmlFor="n">Full name</label>
          <input id="n" value={name} onChange={(e) => setName(e.target.value)} required />
          <label htmlFor="p">Phone</label>
          <input id="p" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {msg && <div className="ok">{msg}</div>}
          {error && <div className="error">{error}</div>}
          <button className="btn full">Save</button>
        </form>
      )}
      {!profile && error && <div className="error">{error}</div>}
      <Link className="btn ghost full" to="/report">Report a damaged bike</Link>
    </main>
  );
}
