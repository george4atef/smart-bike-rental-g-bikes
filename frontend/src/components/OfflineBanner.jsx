import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function OfflineBanner() {
  const { user } = useAuth();
  const [offline, setOffline] = useState(() => !navigator.onLine);

  useEffect(() => {
    const handleOffline = () => setOffline(true);
    const handleOnline = () => setOffline(false);

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    if (offline && !user && window.location.pathname !== '/offline.html') {
      window.location.replace('/offline.html');
    }
  }, [offline, user]);

  if (!offline) {
    return null;
  }

  return <div className="banner">You are offline. Showing saved data.</div>;
}
