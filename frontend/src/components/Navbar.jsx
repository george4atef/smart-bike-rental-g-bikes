import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const I = {
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  bike: 'M5.5 17a3 3 0 1 0 0 .01M18.5 17a3 3 0 1 0 0 .01M5.5 17 9 8h5l4.5 9M14 8l-3 9',
  ride: 'M12 8v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  history: 'M4 5h16M4 12h16M4 19h10',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  chart: 'M5 20V10M12 20V4M19 20v-7',
  flag: 'M5 21V4h11l-1.5 4L16 12H5',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zM3 7l2-3h12M16 14h2',
  tag: 'M3 12V4h8l10 10-8 8L3 12zM7.5 8.5h.01',
  id: 'M3 6h18v12H3zM8 11a2 2 0 1 0 0 .01M13 10h5M13 14h5',
  out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
};
const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const Tab = ({ to, icon, label, cls }) => (
  <NavLink to={to} className={cls}><Icon d={I[icon]} /><span>{label}</span></NavLink>
);

export default function Navbar() {
  const { user, logout } = useAuth();
  if (!user) return null;
  const cls = ({ isActive }) => (isActive ? 'active' : '');
  return (
    <nav className="navbar">
      {user.role === 'admin' ? (
        <>
          <Tab to="/admin/stats" icon="chart" label="Stats" cls={cls} />
          <Tab to="/admin/stations" icon="map" label="Stations" cls={cls} />
          <Tab to="/admin/bikes" icon="bike" label="Bikes" cls={cls} />
          <Tab to="/admin/reports" icon="flag" label="Reports" cls={cls} />
          <Tab to="/admin/pricing" icon="tag" label="Pricing" cls={cls} />
          <Tab to="/admin/ids" icon="id" label="IDs" cls={cls} />
        </>
      ) : (
        <>
          <Tab to="/stations" icon="map" label="Stations" cls={cls} />
          <Tab to="/bikes" icon="bike" label="Bikes" cls={cls} />
          <Tab to="/ride" icon="ride" label="Ride" cls={cls} />
          <Tab to="/history" icon="history" label="History" cls={cls} />
          <Tab to="/wallet" icon="wallet" label="Wallet" cls={cls} />
          <Tab to="/profile" icon="user" label="Profile" cls={cls} />
        </>
      )}
      <button onClick={logout}><Icon d={I.out} /><span>Logout</span></button>
    </nav>
  );
}
