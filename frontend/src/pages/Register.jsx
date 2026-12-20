import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Brand from '../components/Brand.jsx';
import { errorMessage } from '../api/client.js';

export default function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ full_name: '', email: '', phone_number: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');
    setBusy(true);
    try {
      const body = { ...form };
      if (!body.phone_number) delete body.phone_number;
      await register(body);
      nav('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page auth">
      <Brand subtitle="Create your rider account" />
      <h1>Create account</h1>
      <form className="card" onSubmit={submit}>
        <label htmlFor="name">Full name</label>
        <input id="name" value={form.full_name} onChange={set('full_name')} required />
        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={form.email} onChange={set('email')} required />
        <label htmlFor="phone">Phone (optional)</label>
        <input id="phone" value={form.phone_number} onChange={set('phone_number')} />
        <label htmlFor="pw">Password (8+ characters)</label>
        <input id="pw" type="password" value={form.password} onChange={set('password')} required />
        {error && <div className="error">{error}</div>}
        <button className="btn full" disabled={busy}>{busy ? 'Creating...' : 'Register'}</button>
      </form>
      <p>Already have an account? <Link to="/login">Sign in</Link></p>
    </main>
  );
}
