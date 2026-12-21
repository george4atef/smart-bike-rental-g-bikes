import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import Membership from '../components/Membership.jsx';
import PhoneVerify from '../components/PhoneVerify.jsx';
import IdVerify from '../components/IdVerify.jsx';

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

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

  const changePassword = async (e) => {
    e.preventDefault();
    setPwMsg(''); setPwError('');
    if (pw.next.length < 8) return setPwError('New password must be at least 8 characters.');
    if (pw.next !== pw.again) return setPwError('The new passwords do not match.');
    setPwBusy(true);
    try {
      await client.post('/users/me/password', { current_password: pw.current, new_password: pw.next });
      setPw({ current: '', next: '', again: '' });
      setPwMsg('Password changed. Use it the next time you sign in.');
    } catch (err) {
      setPwError(errorMessage(err));
    } finally {
      setPwBusy(false);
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
      {profile && (
        <>
          <Membership />
          <h2>Verification</h2>
          <PhoneVerify key={profile.phone_number} />
          <IdVerify />
        </>
      )}
      {profile && (
        <>
          <h2>Change password</h2>
          <form className="card" onSubmit={changePassword}>
            <label htmlFor="cp">Current password</label>
            <input id="cp" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
            <label htmlFor="np">New password (8+ characters)</label>
            <input id="np" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required />
            <label htmlFor="np2">Repeat new password</label>
            <input id="np2" type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} required />
            {pwMsg && <div className="ok">{pwMsg}</div>}
            {pwError && <div className="error">{pwError}</div>}
            <button className="btn full" disabled={pwBusy}>{pwBusy ? 'Saving...' : 'Change password'}</button>
          </form>
        </>
      )}
      {!profile && error && <div className="error">{error}</div>}
      <Link className="btn ghost full" to="/report">Report a damaged bike</Link>
    </main>
  );
}
