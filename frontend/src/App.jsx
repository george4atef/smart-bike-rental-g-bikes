import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Navbar from './components/Navbar.jsx';
import OfflineBanner from './components/OfflineBanner.jsx';

import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Stations from './pages/Stations.jsx';
import Bikes from './pages/Bikes.jsx';
import Unlock from './pages/Unlock.jsx';
import Ride from './pages/Ride.jsx';
import History from './pages/History.jsx';
import Profile from './pages/Profile.jsx';
import Report from './pages/Report.jsx';
import Wallet from './pages/Wallet.jsx';
import AdminStations from './pages/admin/AdminStations.jsx';
import AdminBikes from './pages/admin/AdminBikes.jsx';
import AdminReports from './pages/admin/AdminReports.jsx';
import AdminStats from './pages/admin/AdminStats.jsx';
import AdminPricing from './pages/admin/AdminPricing.jsx';
import AdminVerifications from './pages/admin/AdminVerifications.jsx';

function Home() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'admin' ? '/admin/stats' : '/stations'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <OfflineBanner />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route element={<ProtectedRoute role="rider" />}>
            <Route path="/stations" element={<Stations />} />
            <Route path="/bikes" element={<Bikes />} />
            <Route path="/unlock/:bikeId" element={<Unlock />} />
            <Route path="/ride" element={<Ride />} />
            <Route path="/history" element={<History />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/report" element={<Report />} />
            <Route path="/wallet" element={<Wallet />} />
          </Route>

          <Route element={<ProtectedRoute role="admin" />}>
            <Route path="/admin/stations" element={<AdminStations />} />
            <Route path="/admin/bikes" element={<AdminBikes />} />
            <Route path="/admin/reports" element={<AdminReports />} />
            <Route path="/admin/stats" element={<AdminStats />} />
            <Route path="/admin/pricing" element={<AdminPricing />} />
            <Route path="/admin/ids" element={<AdminVerifications />} />
          </Route>

          <Route path="*" element={<Home />} />
        </Routes>
        <Navbar />
      </BrowserRouter>
    </AuthProvider>
  );
}
