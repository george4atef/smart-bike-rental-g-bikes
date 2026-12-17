import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  if (!user) return null;
  const cls = ({ isActive }) => (isActive ? 'active' : '');
  return (
    <nav className="navbar">
      {user.role === 'admin' ? (
        <>
          <NavLink to="/admin/stats" className={cls}>Stats</NavLink>
          <NavLink to="/admin/stations" className={cls}>Stations</NavLink>
          <NavLink to="/admin/bikes" className={cls}>Bikes</NavLink>
          <NavLink to="/admin/reports" className={cls}>Reports</NavLink>
        </>
      ) : (
        <>
          <NavLink to="/stations" className={cls}>Stations</NavLink>
          <NavLink to="/bikes" className={cls}>Bikes</NavLink>
          <NavLink to="/ride" className={cls}>Ride</NavLink>
          <NavLink to="/history" className={cls}>History</NavLink>
          <NavLink to="/profile" className={cls}>Profile</NavLink>
        </>
      )}
      <button onClick={logout}>Logout</button>
    </nav>
  );
}
